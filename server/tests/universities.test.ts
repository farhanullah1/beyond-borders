import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import session from "express-session";
import {
  buildUniversityWhere,
  parseUniversityFilters,
  serializeUniversity,
  universityInitials,
} from "../src/services/universities.js";

process.env.SECRET_KEY = "test_secret_key_for_vitest_only";

describe("Module 3: university filter rules", () => {
  it("trims search text and country", () => {
    expect(parseUniversityFilters({ q: "  munich ", country: " Germany " })).toEqual({ q: "munich", country: "Germany" });
  });

  it("ignores non-text values", () => {
    expect(parseUniversityFilters({ q: ["a"], country: 5 })).toEqual({ q: "", country: "" });
  });

  it("searches name and city, and matches country exactly (any case)", () => {
    const where = buildUniversityWhere({ q: "milan", country: "italy" });
    expect(where.OR).toHaveLength(2);
    expect(where.country).toEqual({ equals: "italy", mode: "insensitive" });
  });

  it("has no filters when nothing is chosen", () => {
    expect(buildUniversityWhere({ q: "", country: "" })).toEqual({});
  });

  it("builds readable initials", () => {
    expect(universityInitials("Technical University of Munich (TUM)")).toBe("TUM");
    expect(universityInitials("Eötvös Loránd University (ELTE)")).toBe("ELTE");
    expect(universityInitials("Stanford University")).toBe("SU");
    expect(universityInitials("Politecnico di Milano")).toBe("PM");
  });

  it("adds initials and encoded links", () => {
    const out = serializeUniversity({ name: "Carnegie Mellon University", country: "United States" });
    expect(out.initials).toBe("CMU");
    expect(out.links.country).toBe("/countries?q=United%20States");
  });
});

// ------------------------------------------------------------------ API routes

const tum = {
  id: 1,
  name: "Technical University of Munich (TUM)",
  country: "Germany",
  city: "Munich",
  official_website: "https://www.tum.de/en/",
  logo_url: null,
};

const uniFindMany = vi.fn();
const uniFindUnique = vi.fn();
const countryFindFirst = vi.fn();

vi.mock("../src/db/prisma.js", () => ({
  prisma: {
    university: {
      findMany: (a: unknown) => uniFindMany(a),
      findUnique: (a: unknown) => uniFindUnique(a),
    },
    country: { findFirst: (a: unknown) => countryFindFirst(a) },
  },
}));

const { createApp } = await import("../src/app.js");
const makeApp = () => createApp({ sessionStore: new session.MemoryStore() });

describe("Module 3: University Explorer API", () => {
  beforeEach(() => {
    uniFindMany.mockReset();
    uniFindUnique.mockReset();
    countryFindFirst.mockReset();
  });

  it("lists universities without needing a login", async () => {
    uniFindMany.mockResolvedValue([tum]);
    const res = await request(makeApp()).get("/api/universities?country=Germany&q=munich");
    expect(res.status).toBe(200);
    expect(res.body.count).toBe(1);
    expect(res.body.data[0].initials).toBe("TUM");
    const args = uniFindMany.mock.calls[0][0];
    expect(args.where.country).toEqual({ equals: "Germany", mode: "insensitive" });
  });

  it("returns the list of countries for the filter", async () => {
    uniFindMany.mockResolvedValue([{ country: "Germany" }, { country: "Italy" }]);
    const res = await request(makeApp()).get("/api/universities/filters");
    expect(res.status).toBe(200);
    expect(res.body.countries).toEqual(["Germany", "Italy"]);
  });

  it("shows a university with its country details", async () => {
    uniFindUnique.mockResolvedValue(tum);
    countryFindFirst.mockResolvedValue({ name: "Germany", slug: "germany", flag_emoji: "🇩🇪" });
    const res = await request(makeApp()).get("/api/universities/1");
    expect(res.status).toBe(200);
    expect(res.body.data.country_info.slug).toBe("germany");
  });

  it("still works when the country isn't in the catalogue yet", async () => {
    uniFindUnique.mockResolvedValue({ ...tum, country: "Atlantis" });
    countryFindFirst.mockResolvedValue(null);
    const res = await request(makeApp()).get("/api/universities/1");
    expect(res.status).toBe(200);
    expect(res.body.data.country_info).toBeNull();
  });

  it("returns 404 for unknown or invalid ids without querying", async () => {
    uniFindUnique.mockResolvedValue(null);
    expect((await request(makeApp()).get("/api/universities/999")).status).toBe(404);
    expect((await request(makeApp()).get("/api/universities/abc")).status).toBe(404);
    expect((await request(makeApp()).get("/api/universities/-1")).status).toBe(404);
    expect(uniFindUnique).toHaveBeenCalledTimes(1);
  });
});
