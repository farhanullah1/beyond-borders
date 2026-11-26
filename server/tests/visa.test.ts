import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import session from "express-session";
import argon2 from "argon2";
import { calculateFunds, groupByStage, parseMonths, splitProviders } from "../src/services/visa.js";

process.env.SECRET_KEY = "test_secret_key_for_vitest_only";

describe("Module 10: visa rules", () => {
  it("keeps the calculator between 1 and 24 whole months", () => {
    expect(parseMonths("12")).toBe(12);
    expect(parseMonths("0")).toBe(1);
    expect(parseMonths("99")).toBe(24);
    expect(parseMonths("6.6")).toBe(7);
    expect(parseMonths("abc")).toBe(12);
    expect(parseMonths(undefined)).toBe(12);
  });

  it("calculates Germany's blocked account: 12 x €992 = €11,904", () => {
    expect(calculateFunds({ financial_amount_num: 992, currency: "EUR" }, 12)).toEqual({ months: 12, monthly: 992, currency: "EUR", total: 11904 });
  });

  it("avoids floating-point noise", () => {
    expect(calculateFunds({ financial_amount_num: 0.1, currency: "EUR" }, 3).total).toBe(0.3);
  });

  it("splits providers and groups checklist stages in order", () => {
    expect(splitProviders("Expatrio, Fintiba ,Coracle")).toEqual(["Expatrio", "Fintiba", "Coracle"]);
    expect(splitProviders(null)).toEqual([]);
    const groups = groupByStage([
      { stage: "Arrival", display_order: 3 },
      { stage: "Documents", display_order: 1 },
      { stage: "Documents", display_order: 2 },
    ]);
    expect(groups.map((g) => [g.stage, g.items.length])).toEqual([["Documents", 2], ["Arrival", 1]]);
  });
});

const passwordHash = await argon2.hash("Password123", { type: argon2.argon2id });
const users = [{ id: 1, full_name: "Ali Khan", email: "ali@example.com", password_hash: passwordHash, created_at: new Date() }];

const germany = {
  id: 1,
  country: "Germany",
  country_code: "DE",
  financial_amount_num: 992,
  currency: "EUR",
  approved_providers: "Expatrio, Fintiba",
  last_verified_at: null,
  next_review_date: null,
  checklist_items: [
    { id: 10, visa_guide_id: 1, stage: "Pre-Application", title: "APS Certificate", display_order: 1 },
    { id: 11, visa_guide_id: 1, stage: "Documents", title: "Blocked account", display_order: 2 },
  ],
};

const db = {
  findFirst: vi.fn(),
  progressFindMany: vi.fn(),
  itemFindUnique: vi.fn(),
  upsert: vi.fn(),
  deleteMany: vi.fn(),
  count: vi.fn(),
  itemCount: vi.fn(),
};

vi.mock("../src/db/prisma.js", () => ({
  prisma: {
    user: {
      findUnique: async ({ where }: { where: { email?: string; id?: number } }) => {
        const u = users.find((x) => (where.email ? x.email === where.email : x.id === where.id));
        return u ? { ...u, profile: null } : null;
      },
    },
    visaGuide: { findFirst: (a: unknown) => db.findFirst(a), findMany: async () => [] },
    visaChecklistItem: { findUnique: (a: unknown) => db.itemFindUnique(a), count: (a: unknown) => db.itemCount(a) },
    visaChecklistProgress: {
      findMany: (a: unknown) => db.progressFindMany(a),
      upsert: (a: unknown) => db.upsert(a),
      deleteMany: (a: unknown) => db.deleteMany(a),
      count: (a: unknown) => db.count(a),
    },
  },
}));

const { createApp } = await import("../src/app.js");
const makeApp = () => createApp({ sessionStore: new session.MemoryStore() });

describe("Module 10: visa API", () => {
  beforeEach(() => {
    Object.values(db).forEach((m) => m.mockReset());
    db.findFirst.mockResolvedValue(germany);
    db.progressFindMany.mockResolvedValue([{ item_id: 10 }]);
    db.itemFindUnique.mockResolvedValue(germany.checklist_items[0]);
    db.count.mockResolvedValue(1);
    db.itemCount.mockResolvedValue(2);
  });

  it("finds a guide by name or country code, for visitors without progress", async () => {
    const res = await request(makeApp()).get("/api/visa/de");
    expect(res.status).toBe(200);
    expect(res.body.data.funds.total).toBe(11904);
    expect(res.body.data.approved_providers).toEqual(["Expatrio", "Fintiba"]);
    expect(res.body.data.stages[0].items[0].completed).toBeNull();
    expect(res.body.data.progress).toBeNull();
  });

  it("calculates funds for a chosen number of months", async () => {
    const res = await request(makeApp()).get("/api/visa/germany/funds?months=6");
    expect(res.body).toMatchObject({ months: 6, total: 5952, currency: "EUR" });
  });

  it("shows and saves the logged-in student's ticked items", async () => {
    const agent = request.agent(makeApp());
    await agent.post("/api/auth/login").send({ email: "ali@example.com", password: "Password123" });
    const res = await agent.get("/api/visa/germany");
    expect(res.body.data.progress).toEqual({ completed: 1, total: 2 });
    expect(res.body.data.stages[0].items[0].completed).toBe(true);

    const tick = await agent.post("/api/visa/items/10/progress").send({ completed: true });
    expect(tick.status).toBe(200);
    expect(db.upsert.mock.calls[0][0].create).toEqual({ user_id: 1, item_id: 10 });
  });

  it("needs login to tick items, and rejects unknown items", async () => {
    expect((await request(makeApp()).post("/api/visa/items/10/progress").send({ completed: true })).status).toBe(401);
    const agent = request.agent(makeApp());
    await agent.post("/api/auth/login").send({ email: "ali@example.com", password: "Password123" });
    db.itemFindUnique.mockResolvedValue(null);
    expect((await agent.post("/api/visa/items/999/progress").send({ completed: true })).status).toBe(404);
  });

  it("returns 404 for unknown countries", async () => {
    db.findFirst.mockResolvedValue(null);
    expect((await request(makeApp()).get("/api/visa/atlantis")).status).toBe(404);
  });
});
