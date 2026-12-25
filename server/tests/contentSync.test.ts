import { describe, expect, it } from "vitest";
import { syncContent, type StarterData } from "../src/services/contentSync.js";

// In-memory stand-in for the Prisma models the sync uses.
function fakeDb() {
  const tables: Record<string, Record<string, unknown>[]> = {
    country: [], university: [], scholarship: [], visaGuide: [], applicationGuide: [], contentSync: [],
  };
  let id = 0;
  const matches = (row: Record<string, unknown>, where: Record<string, unknown>) =>
    Object.entries(where).every(([k, v]) =>
      v && typeof v === "object" ? Object.entries(v).every(([k2, v2]) => row[k2] === v2) : row[k] === v);
  const model = (name: string) => ({
    findUnique: async ({ where }: { where: Record<string, unknown> }) => tables[name].find((r) => matches(r, where)) ?? null,
    findMany: async () => tables[name],
    create: async ({ data }: { data: Record<string, unknown> }) => {
      const row = { id: ++id, ...data };
      tables[name].push(row);
      return row;
    },
  });
  return { tables, db: Object.fromEntries(Object.keys(tables).map((t) => [t, model(t)])) };
}

const data = (): StarterData => ({
  countries: [
    { name: "Germany", slug: "germany", intakes: [] },
    { name: "Japan", slug: "japan", degree_programs: null, intakes: [{ name: "April intake", notes: null }] },
  ],
  universities: [{ id: 9, name: "Kyoto University", country: "Japan", city: "Kyoto", official_website: "https://k", logo_url: null }],
  scholarships: [{ name: "MEXT", country: "Japan", opening_date: "2027-04-15", closing_date: "2027-05-31", eligibility: { min_cgpa: null, eligible_nationalities: ["Pakistani"] } }],
  visaGuides: [{ country: "Japan", checklist: [{ title: "CoE", stage: "Pre-Application" }] }],
  guides: [
    { slug: "japan", country: "Japan", title: "Japan Application Guide", steps: [{ step_number: 1, title: "Choose", official_links: null, documents: [{ name: "Passport" }] }] },
    { slug: "peru", country: "Peru", title: "Peru Application Guide", steps: [] },
  ],
});

describe("starter data sync", () => {
  it("adds only what is missing and never touches existing records", async () => {
    const { db, tables } = fakeDb();
    tables.country.push({ id: 100, name: "Germany", slug: "germany", tagline: "edited by an admin" });

    const result = await syncContent(db, data(), new Date("2026-12-24T00:00:00Z"));

    expect(result.added).toEqual({ countries: 1, universities: 1, scholarships: 1, visa_guides: 1, guides: 1, professors: 0 });
    expect(tables.country.find((c) => c.name === "Germany")?.tagline).toBe("edited by an admin");
    const japan = tables.country.find((c) => c.name === "Japan")!;
    expect(japan.verification_status).toBe("Needs rechecking");
    expect(japan.last_verified_at).toBeNull();
    expect("degree_programs" in japan).toBe(false); // null JSON left out so Prisma stores NULL
    expect(japan.intakes).toEqual({ create: [{ name: "April intake", display_order: 1 }] });
    expect(tables.university[0]).not.toHaveProperty("logo_url");
    const mext = tables.scholarship[0];
    expect((mext.opening_date as Date).toISOString()).toBe("2027-04-15T00:00:00.000Z");
    expect(mext.eligibility).toEqual({ create: { eligible_nationalities: ["Pakistani"] } });
    const guide = tables.applicationGuide[0];
    expect(guide.country_id).toBe(japan.id);
    expect(guide.steps).toEqual({ create: [{ step_number: 1, title: "Choose", documents: { create: [{ name: "Passport", display_order: 1 }] } }] });
  });

  it("does nothing on the next deploy and never re-adds a deleted record", async () => {
    const { db, tables } = fakeDb();
    await syncContent(db, data());
    tables.university.length = 0; // an admin deleted Kyoto University
    const again = await syncContent(db, data());
    expect(Object.values(again.added).every((n) => n === 0)).toBe(true);
    expect(tables.university).toHaveLength(0);
  });

  it("waits to add a country guide until its country exists", async () => {
    const { db, tables } = fakeDb();
    await syncContent(db, data());
    expect(tables.applicationGuide.map((g) => g.slug)).toEqual(["japan"]);
    expect(tables.contentSync.map((r) => r.key)).not.toContain("guide:peru");
  });

  it("corrects an untouched starter professor once, and leaves an edited one alone", async () => {
    const seen: { key: string }[] = [];
    const profs = [
      { id: 1, name: "A", bio: "old", verification_status: "Needs rechecking" },
      { id: 2, name: "B", bio: "edited by an admin", verification_status: "Needs rechecking" },
    ];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db: any = {
      contentSync: { findMany: async () => [...seen], create: async ({ data }: { data: { key: string } }) => seen.push(data) },
      professor: {
        findFirst: async ({ where }: { where: { name: string } }) => profs.find((p) => p.name === where.name) ?? null,
        update: async ({ where, data }: { where: { id: number }; data: object }) => Object.assign(profs.find((p) => p.id === where.id)!, data),
      },
    };
    const none = { countries: [], universities: [], scholarships: [], visaGuides: [], guides: [] };
    const professorFixes = ["A", "B"].map((name) => ({ name, university: "U", was: { bio: "old" }, set: { bio: "new" } }));
    await syncContent(db, { ...none, professorFixes });
    expect(profs.map((p) => p.bio)).toEqual(["new", "edited by an admin"]);
    profs[0].bio = "old";
    await syncContent(db, { ...none, professorFixes });
    expect(profs[0].bio).toBe("old");
  });
});
