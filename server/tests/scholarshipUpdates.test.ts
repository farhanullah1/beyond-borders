import { describe, it, expect, vi, beforeEach } from "vitest";

process.env.SECRET_KEY = "test_secret_key_for_vitest_only";
process.env.AI_SERVICE_URL = "http://ai.internal:8000";
process.env.AI_SERVICE_TOKEN = "svc-token";

// A small in-memory database with just what the updates touch.
type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const db = {
  scholarships: [] as Row[],
  runs: [] as Row[],
  settings: new Map<string, unknown>(),
  countries: [{ name: "Germany", is_active: true, display_order: 1 }, { name: "Japan", is_active: true, display_order: 2 }],
};
const d = (iso: string) => new Date(`${iso}T00:00:00Z`);

vi.mock("../src/db/prisma.js", () => ({
  prisma: {
    appSetting: {
      findUnique: async ({ where }: Row) => (db.settings.has(where.key) ? { key: where.key, value: db.settings.get(where.key) } : null),
      upsert: async ({ where, create }: Row) => db.settings.set(where.key, create.value),
    },
    scholarshipUpdateRun: {
      findFirst: async () => [...db.runs].sort((a, b) => b.started_at - a.started_at)[0] ?? null,
      create: async ({ data }: Row) => {
        const row = { id: db.runs.length + 1, started_at: new Date(), ...data };
        db.runs.push(row);
        return row;
      },
      update: async ({ where, data }: Row) => Object.assign(db.runs.find((r) => r.id === where.id)!, data),
    },
    country: { findMany: async () => db.countries },
    university: { findMany: async () => [{ official_website: "https://www.tum.de/en/" }] },
    visaGuide: { findMany: async () => [{ official_source_url: "https://www.gov.uk/student-visa" }] },
    scholarship: {
      findMany: async ({ where, take }: Row) => {
        let rows = db.scholarships;
        if (where?.closing_date?.lt) rows = rows.filter((s) => s.closing_date < where.closing_date.lt);
        if (where?.closing_date?.gte) rows = rows.filter((s) => s.closing_date >= where.closing_date.gte);
        if (where?.is_published) rows = rows.filter((s) => s.is_published);
        if (where?.OR) rows = rows.filter((s) => !s.next_round_checked_at);
        return take ? rows.slice(0, take) : rows;
      },
      update: async ({ where, data }: Row) => Object.assign(db.scholarships.find((s) => s.id === where.id)!, data),
      create: async ({ data }: Row) => {
        const row = { id: 100 + db.scholarships.length, ...data };
        db.scholarships.push(row);
        return row;
      },
    },
    auditLog: { create: async () => ({}) },
  },
}));

const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

const {
  checkCandidate,
  checkNextRound,
  nameKey,
  isListingSite,
  isOfficialSite,
  runScholarshipUpdates,
  nextRunAt,
  DEFAULT_SETTINGS,
} = await import("../src/services/scholarshipUpdates.js");

const TODAY = d("2026-12-24");
const MEXT = {
  name: "MEXT Research Students",
  country: "Japan",
  funding_organization: "Government of Japan",
  degree_level: "Master/PhD",
  scholarship_category: "Fully funded",
  financial_coverage_summary: "Tuition, a monthly stipend and flights.",
  opening_date: "2027-01-10",
  closing_date: "2027-04-30",
  application_procedure: "Apply through the Embassy of Japan in Islamabad.",
  official_application_url: "https://www.pk.emb-japan.go.jp/itpr_en/mext.html",
  eligibility: { eligible_nationalities: ["Pakistani"], min_cgpa: 3.0, min_toefl_score: 79.6 },
};
const PAGES = [{ url: "https://www.pk.emb-japan.go.jp/itpr_en/mext.html", title: "MEXT" }];
const ctx = {
  today: TODAY,
  now: TODAY,
  countries: ["Germany", "Japan"],
  pages: PAGES,
  existing: { names: ["DAAD Study Scholarships", "Chevening Scholarships"], urls: ["https://www.daad.de/en/"] },
  publish: true,
};

describe("automatic scholarship updates: checking findings", () => {
  it("accepts a finding from an official page Claude read, marked for rechecking", () => {
    const r = checkCandidate(MEXT, ctx);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data).toMatchObject({ country: "Japan", degree_level: "Master/PhD", verification_status: "Needs rechecking", source: "auto", is_published: true });
    expect((r.data.eligibility as Row).create.min_toefl_score).toBe(80);
  });

  it("rejects links Claude never saw, listing sites, past deadlines and unknown destinations", () => {
    const reason = (c: object) => {
      const r = checkCandidate({ ...MEXT, ...c }, ctx);
      return r.ok ? "accepted" : r.reason;
    };
    expect(reason({ official_application_url: "https://made-up.example.org/apply" })).toMatch(/wasn't among the pages/);
    expect(reason({ official_application_url: "https://www.scholarshipsads.com/mext" })).toMatch(/listing or news site/);
    expect(reason({ closing_date: "2026-12-01" })).toMatch(/already passed/);
    expect(reason({ closing_date: "31 April" })).toMatch(/no clear deadline/);
    expect(reason({ country: "Mars" })).toMatch(/isn't on Beyond Borders/);
    expect(reason({ opening_date: "2027-06-01" })).toMatch(/opens after it closes/);
  });

  it("spots scholarships that are already listed under a slightly different name", () => {
    expect(nameKey("The Chevening Scholarship 2027/28")).toBe(nameKey("Chevening Scholarships"));
    const r = checkCandidate({ ...MEXT, name: "Chevening Scholarship 2027", official_application_url: PAGES[0].url }, ctx);
    expect(r.ok ? "" : r.reason).toBe("already on Beyond Borders");
  });

  it("publishes finds from official sites straight away but holds other sites for review", () => {
    const page = "https://www.free-study-grants.example.org/apply";
    const r = checkCandidate({ ...MEXT, official_application_url: page }, { ...ctx, pages: [{ url: page, title: "Grants" }] });
    expect(r.ok && r.held).toMatch(/isn't a site Beyond Borders knows yet/);
    expect(r.ok && r.data.is_published).toBe(false);
    expect(isOfficialSite("pk.emb-japan.go.jp")).toBe(true);
    expect(isOfficialSite("cscuk.fcdo.gov.uk")).toBe(true);
    expect(isOfficialSite("ox.ac.uk")).toBe(true);
    expect(isOfficialSite("www2.daad.de")).toBe(true);
    expect(isOfficialSite("tum.de", new Set(["tum.de"]))).toBe(true);
    expect(isOfficialSite("free-study-grants.example.org")).toBe(false);
  });

  it("knows listing sites by their domain, not by text inside the name", () => {
    expect(isListingSite("scholarshipsads.com")).toBe(true);
    expect(isListingSite("pk.linkedin.com")).toBe(true);
    expect(isListingSite("box.com")).toBe(false);
    expect(isListingSite("daad.de")).toBe(false);
  });

  it("takes a next round only when it is newer and from the official site", () => {
    const current = { official_application_url: "https://www.chevening.org/scholarships/", closing_date: d("2026-11-04") };
    const ok = checkNextRound({ id: 1, found: true, opening_date: "2027-08-05", closing_date: "2027-11-03", source_url: "https://www.chevening.org/apply/" }, current, [], TODAY);
    expect(ok.ok).toBe(true);
    expect(checkNextRound({ id: 1, found: false, note: "Not announced yet." }, current, [], TODAY)).toEqual({ ok: false, reason: "Not announced yet." });
    expect(checkNextRound({ id: 1, found: true, closing_date: "2026-11-04" }, current, [], TODAY).ok).toBe(false);
    expect(checkNextRound({ id: 1, found: true, closing_date: "2027-11-03", source_url: "https://random-blog.example/x" }, current, [], TODAY).ok).toBe(false);
    // Seen, but neither the scholarship's own site nor an official one: not trusted for new dates.
    const blog = "https://random-blog.example/chevening-2027";
    expect(checkNextRound({ id: 1, found: true, closing_date: "2027-11-03", source_url: blog }, current, [{ url: blog, title: "x" }], TODAY))
      .toEqual({ ok: false, reason: "random-blog.example isn't the scholarship's official site" });
  });
});

describe("automatic scholarship updates: a run", () => {
  beforeEach(() => {
    db.scholarships = [
      { id: 1, name: "Chevening Scholarships", country: "United Kingdom", official_application_url: "https://www.chevening.org/scholarships/",
        opening_date: d("2025-08-05"), closing_date: d("2025-11-04"), is_published: true, next_round_checked_at: null },
      { id: 2, name: "DAAD Study Scholarships", country: "Germany", official_application_url: "https://www.daad.de/en/",
        opening_date: d("2026-12-01"), closing_date: d("2026-12-20"), is_published: true, next_round_checked_at: d("2026-12-23") },
    ];
    db.runs = [];
    db.settings.clear();
    fetchMock.mockReset();
  });

  it("without Claude it only reports what closed, and says what's needed", async () => {
    fetchMock.mockImplementation(async (url: string) => ({ ok: true, json: async () => ({ llm: false, web_search: false }) }));
    const r = await runScholarshipUpdates("admin", new Date("2026-12-24T10:00:00Z"));
    expect(r.status).toBe("skipped");
    expect(r.error).toMatch(/Claude API key/);
    expect(r.notes.join(" ")).toMatch(/Closed and taken off the site: DAAD Study Scholarships/);
    expect(db.runs[0].status).toBe("skipped");
  });

  it("with Claude it adds checked findings and moves a closed scholarship to its next round", async () => {
    fetchMock.mockImplementation(async (url: string, init?: { body?: string }) => {
      if (url.endsWith("/health")) return { ok: true, json: async () => ({ llm: true, web_search: true, provider: "Claude (Anthropic)" }) };
      if (url.endsWith("/scholarships/next-round")) {
        const body = JSON.parse(init!.body!);
        expect(body.items.map((i: Row) => i.id)).toEqual([1]); // DAAD was checked yesterday
        return { ok: true, json: async () => ({ updates: [{ id: 1, found: true, opening_date: "2027-08-05", closing_date: "2027-11-03",
          source_url: "https://www.chevening.org/apply" }], pages: [], model: "m" }) };
      }
      if (url.endsWith("/scholarships/discover")) {
        const body = JSON.parse(init!.body!);
        expect(body.countries).toEqual(["Germany", "Japan"]);
        expect(body.existing).toContain("DAAD Study Scholarships");
        return { ok: true, json: async () => ({ candidates: [MEXT, { ...MEXT, name: "Fake award", official_application_url: "https://nowhere.example/" }],
          pages: PAGES, rejected: 0, model: "m" }) };
      }
      throw new Error(`unexpected ${url}`);
    });
    const r = await runScholarshipUpdates("admin", new Date("2026-12-24T10:00:00Z"));
    expect(r).toMatchObject({ status: "done", added: 1, redated: 1 });
    expect(db.scholarships.find((s) => s.name === "MEXT Research Students")).toMatchObject({ source: "auto", is_published: true });
    expect(db.scholarships.find((s) => s.id === 1)).toMatchObject({ closing_date: d("2027-11-03"), verification_status: "Needs rechecking" });
    expect(r.notes.some((n) => n.startsWith("Skipped: Fake award"))).toBe(true);
  });

  it("holds findings for review when the admin asks for that", async () => {
    db.settings.set("scholarship_updates", { ...DEFAULT_SETTINGS, publish: "review" });
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith("/health")) return { ok: true, json: async () => ({ llm: true, web_search: true }) };
      if (url.endsWith("/scholarships/next-round")) return { ok: true, json: async () => ({ updates: [], pages: [], model: "m" }) };
      return { ok: true, json: async () => ({ candidates: [MEXT], pages: PAGES, rejected: 0, model: "m" }) };
    });
    const r = await runScholarshipUpdates("schedule", new Date("2026-12-24T10:00:00Z"));
    expect(r.added).toBe(1);
    expect(db.scholarships.find((s) => s.name === "MEXT Research Students")!.is_published).toBe(false);
    expect(r.notes.join(" ")).toMatch(/waiting for your review/);
  });

  it("schedules the next run after the chosen number of days, and retries a skipped run the next day", async () => {
    const now = new Date("2026-12-24T10:00:00Z");
    expect((await nextRunAt(now))!.getTime()).toBe(now.getTime()); // never run: due now
    db.runs.push({ id: 1, status: "done", started_at: new Date("2026-12-20T10:00:00Z") });
    expect((await nextRunAt(now))!.toISOString()).toBe("2026-12-23T10:00:00.000Z");
    db.runs.push({ id: 2, status: "skipped", started_at: new Date("2026-12-24T09:00:00Z") });
    expect((await nextRunAt(now))!.toISOString()).toBe("2026-12-25T09:00:00.000Z");
    db.settings.set("scholarship_updates", { ...DEFAULT_SETTINGS, enabled: false });
    expect(await nextRunAt(now)).toBeNull();
  });
});
