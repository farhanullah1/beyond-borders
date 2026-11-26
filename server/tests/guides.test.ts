import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import session from "express-session";
import argon2 from "argon2";
import { buildGuideWhere, parseGuideFilters, progressSummary, stepActionPath } from "../src/services/guides.js";

process.env.SECRET_KEY = "test_secret_key_for_vitest_only";

const steps = [
  { id: 11, step_number: 1 },
  { id: 12, step_number: 2 },
  { id: 13, step_number: 3 },
  { id: 14, step_number: 4 },
];

describe("Module 6: guide rules", () => {
  it("summarises progress and finds the next step", () => {
    expect(progressSummary(steps, new Set([11, 12]))).toEqual({ completed: 2, total: 4, percent: 50, next_step_number: 3 });
    expect(progressSummary(steps, new Set([11, 12, 13, 14])).next_step_number).toBeNull();
    expect(progressSummary([], new Set()).percent).toBe(0);
  });

  it("ignores ticked steps from other guides", () => {
    expect(progressSummary(steps, new Set([11, 999])).completed).toBe(1);
  });

  it("finds the next unticked step even if earlier ones are skipped", () => {
    expect(progressSummary(steps, new Set([11, 13])).next_step_number).toBe(2);
  });

  it("points step buttons at the guide's country", () => {
    const de = { name: "Germany", slug: "germany" };
    expect(stepActionPath("/countries", de)).toBe("/countries/germany");
    expect(stepActionPath("/universities", de)).toBe("/universities?country=Germany");
    expect(stepActionPath("/scholarships", null)).toBe("/scholarships");
    expect(stepActionPath("/visa", de)).toBe("/visa");
    expect(stepActionPath(null, de)).toBeNull();
  });

  it("filters to the general guide or a country", () => {
    expect(buildGuideWhere(parseGuideFilters({ country: "general" }))).toEqual({ AND: [{ is_active: true }, { country_id: null }] });
    const de = buildGuideWhere(parseGuideFilters({ country: "Germany" })) as { AND: unknown[] };
    expect(de.AND).toHaveLength(2);
  });
});

// ------------------------------------------------------------------ API routes

const passwordHash = await argon2.hash("Password123", { type: argon2.argon2id });
const users = [{ id: 1, full_name: "Ali Khan", email: "ali@example.com", password_hash: passwordHash, created_at: new Date() }];

const guide = {
  id: 2,
  slug: "germany",
  title: "Applying to Germany",
  is_active: true,
  last_verified_at: null,
  next_review_date: null,
  country: { name: "Germany", slug: "germany", flag_emoji: "🇩🇪" },
  steps: steps.map((s) => ({ ...s, title: `Step ${s.step_number}`, linked_path: "/universities", documents: [] })),
};

const db = {
  guideFindFirst: vi.fn(),
  guideFindMany: vi.fn(),
  progressFindMany: vi.fn(),
  progressUpsert: vi.fn(),
  progressDeleteMany: vi.fn(),
  stepFindFirst: vi.fn(),
  stepFindMany: vi.fn(),
};

vi.mock("../src/db/prisma.js", () => ({
  prisma: {
    user: {
      findUnique: async ({ where }: { where: { email?: string; id?: number } }) => {
        const u = users.find((x) => (where.email ? x.email === where.email : x.id === where.id));
        return u ? { ...u, profile: null } : null;
      },
    },
    applicationGuide: { findFirst: (a: unknown) => db.guideFindFirst(a), findMany: (a: unknown) => db.guideFindMany(a) },
    guideProgress: {
      findMany: (a: unknown) => db.progressFindMany(a),
      upsert: (a: unknown) => db.progressUpsert(a),
      deleteMany: (a: unknown) => db.progressDeleteMany(a),
    },
    guideStep: { findFirst: (a: unknown) => db.stepFindFirst(a), findMany: (a: unknown) => db.stepFindMany(a) },
  },
}));

const { createApp } = await import("../src/app.js");
const makeApp = () => createApp({ sessionStore: new session.MemoryStore() });

async function loggedIn() {
  const agent = request.agent(makeApp());
  await agent.post("/api/auth/login").send({ email: "ali@example.com", password: "Password123" });
  return agent;
}

describe("Module 6: Application Guide API", () => {
  beforeEach(() => {
    Object.values(db).forEach((m) => m.mockReset());
    db.guideFindFirst.mockResolvedValue(guide);
    db.guideFindMany.mockResolvedValue([guide]);
    db.progressFindMany.mockResolvedValue([{ step_id: 11 }]);
    db.stepFindFirst.mockResolvedValue({ id: 12, guide_id: 2 });
    db.stepFindMany.mockResolvedValue(steps);
    db.progressUpsert.mockResolvedValue({});
    db.progressDeleteMany.mockResolvedValue({ count: 1 });
  });

  it("shows guides to visitors without progress", async () => {
    const list = await request(makeApp()).get("/api/guides");
    expect(list.status).toBe(200);
    expect(list.body.data[0].step_count).toBe(4);
    expect(list.body.data[0].progress).toBeNull();

    const detail = await request(makeApp()).get("/api/guides/germany");
    expect(detail.body.data.steps[0].action_path).toBe("/universities?country=Germany");
    expect(detail.body.data.steps[0].completed).toBeNull();
  });

  it("shows a logged-in student's own progress", async () => {
    const agent = await loggedIn();
    const res = await agent.get("/api/guides/germany");
    expect(res.body.data.progress).toMatchObject({ completed: 1, total: 4, next_step_number: 2 });
    expect(db.progressFindMany.mock.calls[0][0].where.user_id).toBe(1);
  });

  it("requires login to tick steps", async () => {
    expect((await request(makeApp()).post("/api/guides/2/steps/12/progress").send({ completed: true })).status).toBe(401);
  });

  it("ticks and unticks a step for the logged-in student", async () => {
    const agent = await loggedIn();
    const on = await agent.post("/api/guides/2/steps/12/progress").send({ completed: true });
    expect(on.status).toBe(200);
    expect(db.progressUpsert.mock.calls[0][0].create).toEqual({ user_id: 1, step_id: 12 });

    await agent.post("/api/guides/2/steps/12/progress").send({ completed: false });
    expect(db.progressDeleteMany.mock.calls[0][0].where).toEqual({ user_id: 1, step_id: 12 });
  });

  it("rejects steps from another guide and bad input", async () => {
    const agent = await loggedIn();
    db.stepFindFirst.mockResolvedValue(null);
    expect((await agent.post("/api/guides/2/steps/999/progress").send({ completed: true })).status).toBe(404);
    expect((await agent.post("/api/guides/2/steps/12/progress").send({ completed: "yes" })).status).toBe(400);
  });

  it("returns 404 for an unknown guide", async () => {
    db.guideFindFirst.mockResolvedValue(null);
    expect((await request(makeApp()).get("/api/guides/atlantis")).status).toBe(404);
  });
});
