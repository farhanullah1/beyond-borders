import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import session from "express-session";
import {
  buildCountryOrderBy,
  buildCountryWhere,
  needsReview,
  parseCountryFilters,
  serializeCountry,
} from "../src/services/countries.js";

process.env.SECRET_KEY = "test_secret_key_for_vitest_only";

describe("Module 2: country filter rules", () => {
  it("parses valid filters and trims the search text", () => {
    const f = parseCountryFilters({ q: "  germany ", max_tuition: "5000", max_living: "800", sort: "tuition_low" });
    expect(f).toEqual({ q: "germany", maxTuition: 5000, maxLiving: 800, sort: "tuition_low" });
  });

  it("ignores invalid numbers and unknown sort values", () => {
    const f = parseCountryFilters({ max_tuition: "-1", max_living: "abc", sort: "drop table" });
    expect(f).toEqual({ q: "", maxTuition: null, maxLiving: null, sort: "name" });
  });

  it("only shows active countries and searches four text fields", () => {
    const where = buildCountryWhere({ q: "research", maxTuition: null, maxLiving: null, sort: "name" });
    expect(where.is_active).toBe(true);
    expect(where.OR).toHaveLength(4);
  });

  it("applies budget limits to the minimum cost", () => {
    const where = buildCountryWhere({ q: "", maxTuition: 1000, maxLiving: 900, sort: "name" });
    expect(where.tuition_min_usd).toEqual({ lte: 1000 });
    expect(where.living_cost_monthly_min_usd).toEqual({ lte: 900 });
    expect(where.OR).toBeUndefined();
  });

  it("sorts by display order by default, and by cost when asked", () => {
    expect(buildCountryOrderBy("name")[0]).toEqual({ display_order: "asc" });
    expect(buildCountryOrderBy("tuition_low")[0]).toEqual({ tuition_min_usd: "asc" });
    expect(buildCountryOrderBy("living_low")[0]).toEqual({ living_cost_monthly_min_usd: "asc" });
  });

  it("flags never-verified and overdue records for review", () => {
    const today = new Date("2026-11-26");
    expect(needsReview({ last_verified_at: null, next_review_date: null }, today)).toBe(true);
    expect(
      needsReview({ last_verified_at: new Date("2026-01-01"), next_review_date: new Date("2026-06-01") }, today)
    ).toBe(true);
    expect(
      needsReview({ last_verified_at: new Date("2026-11-01"), next_review_date: new Date("2027-02-01") }, today)
    ).toBe(false);
  });

  it("serializes dates as YYYY-MM-DD and builds safe links", () => {
    const out = serializeCountry({
      name: "United States",
      last_verified_at: null,
      next_review_date: new Date("2027-02-24T00:00:00Z"),
    });
    expect(out.next_review_date).toBe("2027-02-24");
    expect(out.needs_review).toBe(true);
    expect(out.links.universities).toBe("/universities?country=United%20States");
  });
});

// ------------------------------------------------------------------ API routes

const germany = {
  id: 1,
  name: "Germany",
  slug: "germany",
  flag_emoji: "🇩🇪",
  is_active: true,
  last_verified_at: null,
  next_review_date: null,
  intakes: [{ id: 1, name: "Winter semester" }],
};

const findMany = vi.fn();
const findFirst = vi.fn();
const groupBy = vi.fn();

vi.mock("../src/db/prisma.js", () => ({
  prisma: {
    country: { findMany: (a: unknown) => findMany(a), findFirst: (a: unknown) => findFirst(a) },
    university: { groupBy: (a: unknown) => groupBy(a) },
  },
}));

const { createApp } = await import("../src/app.js");
const makeApp = () => createApp({ sessionStore: new session.MemoryStore() });

describe("Module 2: Country Explorer API", () => {
  beforeEach(() => {
    findMany.mockReset();
    findFirst.mockReset();
    groupBy.mockReset();
    groupBy.mockResolvedValue([
      { country: "Germany", _count: { _all: 2 } },
      { country: "Italy", _count: { _all: 2 } },
    ]);
  });

  it("lists countries without needing a login", async () => {
    findMany.mockResolvedValue([germany]);
    const res = await request(makeApp()).get("/api/countries?max_tuition=5000&sort=tuition_low");
    expect(res.status).toBe(200);
    expect(res.body.count).toBe(1);
    expect(res.body.data[0].needs_review).toBe(true);
    expect(res.body.data[0].universities_count).toBe(2);
    const args = findMany.mock.calls[0][0];
    expect(args.where.tuition_min_usd).toEqual({ lte: 5000 });
  });

  it("finds a country by slug and by id", async () => {
    findFirst.mockResolvedValue(germany);
    const bySlug = await request(makeApp()).get("/api/countries/Germany");
    expect(bySlug.status).toBe(200);
    expect(findFirst.mock.calls[0][0].where).toEqual({ slug: "germany", is_active: true });

    await request(makeApp()).get("/api/countries/1");
    expect(findFirst.mock.calls[1][0].where).toEqual({ id: 1, is_active: true });
  });

  it("returns 404 for an unknown country", async () => {
    findFirst.mockResolvedValue(null);
    const res = await request(makeApp()).get("/api/countries/atlantis");
    expect(res.status).toBe(404);
  });

  it("returns the filter options", async () => {
    findMany.mockResolvedValue([{ id: 1, name: "Germany", slug: "germany", flag_emoji: "🇩🇪" }]);
    const res = await request(makeApp()).get("/api/countries/filters");
    expect(res.status).toBe(200);
    expect(res.body.sort_options).toHaveLength(3);
    expect(res.body.countries[0].slug).toBe("germany");
  });

  it("returns a clean 500 when the database fails", async () => {
    findMany.mockRejectedValue(new Error("db down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await request(makeApp()).get("/api/countries");
    expect(res.status).toBe(500);
    expect(res.body.error).toBeTruthy();
  });
});
