import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import session from "express-session";
import argon2 from "argon2";
import {
  buildScholarshipWhere,
  cgpaOn4,
  evaluateMatch,
  parseScholarshipFilters,
  serializeScholarship,
  timelineStatus,
  type MatchEligibility,
  type MatchProfile,
} from "../src/services/scholarships.js";

process.env.SECRET_KEY = "test_secret_key_for_vitest_only";

const d = (iso: string) => new Date(`${iso}T00:00:00Z`);
const TODAY = d("2026-11-26");

const daadElig: MatchEligibility = {
  eligible_nationalities: ["Pakistani", "Developing Countries"],
  min_cgpa: 3.0,
  eligible_fields: ["Computer Science", "Data Science", "All Fields"],
  english_requirement_type: "IELTS 6.5 or TOEFL iBT 88",
  min_ielts_score: 6.5,
  min_toefl_score: 88,
  requires_professor_acceptance: false,
  additional_notes: null,
};

const ali: MatchProfile = {
  nationality: "Pakistan",
  score_type: "cgpa",
  score_scale: 4,
  score_value: 3.65,
  field_of_study: "Computer Science",
  english_test: "IELTS",
  english_score: 7.5,
};

describe("Module 4: eligibility matching", () => {
  it("treats 'Pakistan' in the profile as matching 'Pakistani' (old-app bug)", () => {
    const r = evaluateMatch(ali, daadElig, "Open");
    expect(r.met.some((m) => m.startsWith("Nationality"))).toBe(true);
    expect(r.not_met).toHaveLength(0);
  });

  it("gives a strong match when everything is met", () => {
    const r = evaluateMatch(ali, daadElig, "Open");
    expect(r.label).toBe("Strong potential match");
    expect(r.score).toBe(100);
    expect(r.disclaimer).toMatch(/does not guarantee/);
  });

  it("never fails a student just because a list says 'Developing Countries'", () => {
    const r = evaluateMatch({ ...ali, nationality: "Kenya" }, daadElig, "Open");
    expect(r.not_met).toHaveLength(0);
    expect(r.needs_confirmation.some((c) => c.includes("Kenya"))).toBe(true);
  });

  it("converts grades from other scales to 4.0 (old app compared raw numbers)", () => {
    expect(cgpaOn4({ score_type: "cgpa", score_scale: 5, score_value: 4 })).toBe(3.2);
    expect(cgpaOn4({ score_type: "cgpa", score_scale: 10, score_value: 7 })).toBe(2.8);
    const r = evaluateMatch({ ...ali, score_scale: 10, score_value: 7 }, daadElig, "Open");
    expect(r.label).toBe("Requirements not met");
    expect(r.not_met[0]).toMatch(/2\.80 < 3/);
  });

  it("doesn't guess with percentages or impossible values", () => {
    expect(cgpaOn4({ score_type: "percentage", score_scale: 100, score_value: 85 })).toBeNull();
    expect(cgpaOn4({ score_type: "cgpa", score_scale: 4, score_value: 7 })).toBeNull();
    const r = evaluateMatch({ ...ali, score_type: "percentage", score_scale: 100, score_value: 85 }, daadElig, "Open");
    expect(r.not_met).toHaveLength(0);
    expect(r.needs_confirmation.some((c) => c.includes("percentage"))).toBe(true);
  });

  it("uses the separate English test and score fields", () => {
    expect(evaluateMatch({ ...ali, english_score: 6 }, daadElig, "Open").not_met[0]).toMatch(/IELTS/);
    expect(evaluateMatch({ ...ali, english_test: "TOEFL", english_score: 95 }, daadElig, "Open").label).toBe(
      "Strong potential match"
    );
    const none = evaluateMatch({ ...ali, english_test: "None", english_score: null }, daadElig, "Open");
    expect(none.label).toBe("Possibly eligible: confirm details");
  });

  it("asks for missing profile details instead of failing", () => {
    const empty: MatchProfile = {
      nationality: null, score_type: "cgpa", score_scale: 4, score_value: null,
      field_of_study: null, english_test: "None", english_score: null,
    };
    const r = evaluateMatch(empty, daadElig, "Open");
    expect(r.not_met).toHaveLength(0);
    expect(r.needs_confirmation.length).toBeGreaterThanOrEqual(4);
  });

  it("marks closed or expired scholarships as closed whatever the profile", () => {
    expect(evaluateMatch(ali, daadElig, "Closed").label).toBe("Closed");
    expect(evaluateMatch(ali, daadElig, "Open", true).score).toBe(0);
  });

  it("flags a supervisor letter when required", () => {
    const r = evaluateMatch(ali, { ...daadElig, requires_professor_acceptance: true }, "Open");
    expect(r.needs_confirmation.some((c) => c.includes("supervisor"))).toBe(true);
  });
});

describe("Module 4: list filters and timeline", () => {
  it("rejects unknown degree and category values", () => {
    expect(parseScholarshipFilters({ degree: "Diploma", category: "Free money" })).toMatchObject({ degree: "", category: "" });
  });

  it("hides closed scholarships by default", () => {
    const where = buildScholarshipWhere(parseScholarshipFilters({}), TODAY) as { AND: unknown[] };
    expect(where.AND).toContainEqual({ closing_date: { gte: TODAY } });
    expect(buildScholarshipWhere(parseScholarshipFilters({ include_closed: "true" }), TODAY)).toEqual({ AND: [{ is_published: true }] });
  });

  it("never lists scholarships that are waiting for review, even with closed ones shown", () => {
    for (const includeClosed of [false, true]) {
      const where = buildScholarshipWhere({ q: "", country: "", degree: "", category: "", includeClosed }, TODAY) as { AND: unknown[] };
      expect(where.AND[0]).toEqual({ is_published: true });
    }
  });

  it("shows Master/PhD scholarships for Master but not for Bachelor (old-app bug)", () => {
    const master = buildScholarshipWhere({ q: "", country: "", degree: "Master", category: "", includeClosed: true });
    const bachelor = buildScholarshipWhere({ q: "", country: "", degree: "Bachelor", category: "", includeClosed: true });
    expect(master).toEqual({ AND: [{ is_published: true }, { degree_level: { in: ["Master", "Master/PhD", "Bachelor/Master", "All levels"] } }] });
    expect(bachelor).toEqual({ AND: [{ is_published: true }, { degree_level: { in: ["Bachelor", "Bachelor/Master", "All levels"] } }] });
  });

  it("works out Upcoming / Open / Closed, counting the closing day as open", () => {
    expect(timelineStatus(d("2027-01-01"), d("2027-02-01"), TODAY)).toBe("Upcoming");
    expect(timelineStatus(d("2026-10-01"), d("2026-11-26"), TODAY)).toBe("Open");
    expect(timelineStatus(d("2026-01-01"), d("2026-05-15"), TODAY)).toBe("Closed");
  });

  it("serializes dates, days left and review status", () => {
    const out = serializeScholarship(
      {
        opening_date: d("2026-08-15"),
        closing_date: d("2027-01-15"),
        last_verified_at: null,
        next_review_date: d("2027-02-24"),
        verification_status: "Needs rechecking",
      },
      TODAY
    );
    expect(out.closing_date).toBe("2027-01-15");
    expect(out.timeline_status).toBe("Open");
    expect(out.days_until_close).toBe(50);
    expect(out.needs_review).toBe(true);
  });
});

// ------------------------------------------------------------------ API routes

const passwordHash = await argon2.hash("Password123", { type: argon2.argon2id });
const users = [
  { id: 1, full_name: "Ali Khan", email: "ali@example.com", password_hash: passwordHash, created_at: new Date() },
  { id: 2, full_name: "Sara Ahmed", email: "sara@example.com", password_hash: passwordHash, created_at: new Date() },
];

const daad = {
  id: 10,
  name: "DAAD Study Scholarships",
  country: "Germany",
  opening_date: d("2026-08-15"),
  closing_date: d("2099-01-15"),
  last_verified_at: null,
  next_review_date: null,
  verification_status: "Needs rechecking",
  eligibility: daadElig,
};

const db = {
  scholarshipFindMany: vi.fn(),
  scholarshipFindUnique: vi.fn(),
  savedUpsert: vi.fn(),
  savedFindUnique: vi.fn(),
  savedFindMany: vi.fn(),
  savedDeleteMany: vi.fn(),
};

vi.mock("../src/db/prisma.js", () => ({
  prisma: {
    user: {
      findUnique: async ({ where }: { where: { email?: string; id?: number } }) => {
        const u = users.find((x) => (where.email ? x.email === where.email : x.id === where.id));
        return u ? { ...u, profile: null } : null;
      },
    },
    studentProfile: {
      findUnique: async ({ where }: { where: { user_id: number } }) =>
        where.user_id === 1 ? { ...ali, preferred_destination: "Germany" } : null,
    },
    scholarship: {
      findMany: (a: unknown) => db.scholarshipFindMany(a),
      findUnique: (a: unknown) => db.scholarshipFindUnique(a),
    },
    savedScholarship: {
      upsert: (a: unknown) => db.savedUpsert(a),
      findUnique: (a: unknown) => db.savedFindUnique(a),
      findMany: (a: unknown) => db.savedFindMany(a),
      deleteMany: (a: unknown) => db.savedDeleteMany(a),
    },
  },
}));

const { createApp } = await import("../src/app.js");
const makeApp = () => createApp({ sessionStore: new session.MemoryStore() });

async function loggedInAs(email: string) {
  const agent = request.agent(makeApp());
  const res = await agent.post("/api/auth/login").send({ email, password: "Password123" });
  expect(res.status).toBe(200);
  return agent;
}

describe("Module 4: Scholarship Finder API", () => {
  beforeEach(() => {
    Object.values(db).forEach((m) => m.mockReset());
    db.scholarshipFindMany.mockResolvedValue([daad]);
    db.scholarshipFindUnique.mockResolvedValue(daad);
    db.savedFindUnique.mockResolvedValue(null);
    db.savedUpsert.mockResolvedValue({});
    db.savedDeleteMany.mockResolvedValue({ count: 1 });
    db.savedFindMany.mockResolvedValue([]);
  });

  it("lets visitors browse, but gives them no personal match", async () => {
    const list = await request(makeApp()).get("/api/scholarships?country=Germany");
    expect(list.status).toBe(200);
    expect(list.body.data[0].timeline_status).toBe("Open");

    const detail = await request(makeApp()).get("/api/scholarships/10");
    expect(detail.status).toBe(200);
    expect(detail.body.match).toBeNull();
  });

  it("matches against the logged-in student's real profile (old app used a made-up profile)", async () => {
    const agent = await loggedInAs("ali@example.com");
    const res = await agent.get("/api/scholarships/10");
    expect(res.body.match.label).toBe("Strong potential match");
  });

  it("requires login for matches, saved list and saving", async () => {
    const app = makeApp();
    expect((await request(app).get("/api/scholarships/matches")).status).toBe(401);
    expect((await request(app).get("/api/scholarships/saved")).status).toBe(401);
    expect((await request(app).post("/api/scholarships/10/save")).status).toBe(401);
  });

  it("saves for the logged-in user and ignores any user_id in the request (old-app bug)", async () => {
    const agent = await loggedInAs("sara@example.com");
    const res = await agent.post("/api/scholarships/10/save").send({ user_id: 1 });
    expect(res.status).toBe(200);
    const arg = db.savedUpsert.mock.calls[0][0];
    expect(arg.create).toEqual({ user_id: 2, scholarship_id: 10 });
  });

  it("unsaves only the logged-in user's entry", async () => {
    const agent = await loggedInAs("sara@example.com");
    await agent.delete("/api/scholarships/10/save");
    expect(db.savedDeleteMany.mock.calls[0][0].where).toEqual({ user_id: 2, scholarship_id: 10 });
  });

  it("returns personal matches, preferred country first", async () => {
    const agent = await loggedInAs("ali@example.com");
    db.scholarshipFindMany.mockResolvedValue([{ ...daad, id: 11, country: "Italy" }, daad]);
    const res = await agent.get("/api/scholarships/matches");
    expect(res.status).toBe(200);
    expect(res.body.data[0].country).toBe("Germany");
    expect(res.body.data[0].match.score).toBe(100);
  });

  it("returns 404 for unknown or invalid scholarships", async () => {
    db.scholarshipFindUnique.mockResolvedValue(null);
    expect((await request(makeApp()).get("/api/scholarships/999")).status).toBe(404);
    expect((await request(makeApp()).get("/api/scholarships/abc")).status).toBe(404);
  });
});
