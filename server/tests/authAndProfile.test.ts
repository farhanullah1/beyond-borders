import { describe, it, expect, beforeEach, vi } from "vitest";
import request from "supertest";
import session from "express-session";

// Set SECRET_KEY before importing app
process.env.SECRET_KEY = "test_secret_key_for_vitest_only";

// In-memory store for users and profiles to test Express routes without requiring a live Postgres instance
const usersStore: Array<{
  id: number;
  full_name: string;
  email: string;
  password_hash: string;
  created_at: Date;
}> = [];
const profilesStore: Array<Record<string, unknown>> = [];
let nextUserId = 1;
let nextProfileId = 1;

vi.mock("../src/db/prisma.js", () => ({
  prisma: {
    user: {
      findUnique: async ({ where }: { where: { email?: string; id?: number } }) => {
        const user = usersStore.find(
          (u) => (where.email ? u.email === where.email : u.id === where.id)
        );
        if (!user) return null;
        const profile = profilesStore.find((p) => p.user_id === user.id) ?? null;
        return { ...user, profile };
      },
      create: async ({
        data,
      }: {
        data: { full_name: string; email: string; password_hash: string };
      }) => {
        const user = {
          id: nextUserId++,
          full_name: data.full_name,
          email: data.email,
          password_hash: data.password_hash,
          created_at: new Date(),
        };
        usersStore.push(user);
        const profile = {
          id: nextProfileId++,
          user_id: user.id,
          nationality: "Pakistan",
          current_country: null,
          current_degree: null,
          previous_qualification: null,
          score_type: "cgpa",
          score_scale: 4.0,
          score_value: null,
          field_of_study: null,
          graduation_year: null,
          english_test: "None",
          english_score: null,
          preferred_destination: null,
          budget_amount: null,
          budget_currency: "USD",
          updated_at: new Date(),
        };
        profilesStore.push(profile);
        return { ...user, profile };
      },
    },
    studentProfile: {
      findUnique: async ({ where }: { where: { user_id: number } }) => {
        return profilesStore.find((p) => p.user_id === where.user_id) ?? null;
      },
      create: async ({ data }: { data: { user_id: number } }) => {
        const profile = {
          id: nextProfileId++,
          user_id: data.user_id,
          nationality: "Pakistan",
          score_type: "cgpa",
          score_scale: 4.0,
          english_test: "None",
          budget_currency: "USD",
          updated_at: new Date(),
        };
        profilesStore.push(profile);
        return profile;
      },
      upsert: async ({
        where,
        update,
      }: {
        where: { user_id: number };
        update: Record<string, unknown>;
      }) => {
        const idx = profilesStore.findIndex((p) => p.user_id === where.user_id);
        profilesStore[idx] = { ...profilesStore[idx], ...update, updated_at: new Date() };
        return profilesStore[idx];
      },
    },
  },
}));

const { createApp } = await import("../src/app.js");

describe("Module 1: Auth & Student Profile API", () => {
  beforeEach(() => {
    usersStore.length = 0;
    profilesStore.length = 0;
    nextUserId = 1;
    nextProfileId = 1;
  });

  function makeApp() {
    return createApp({ sessionStore: new session.MemoryStore() });
  }

  it("rejects unauthenticated requests to /api/me and /api/profile", async () => {
    const app = makeApp();
    const resMe = await request(app).get("/api/me");
    expect(resMe.status).toBe(401);

    const resProf = await request(app).get("/api/profile");
    expect(resProf.status).toBe(401);
  });

  it("registers a new user and rejects duplicate email", async () => {
    const app = makeApp();
    const agent = request.agent(app);

    const res1 = await agent.post("/api/auth/register").send({
      full_name: "Sara Ahmed",
      email: "sara@example.com",
      password: "Password123",
    });
    expect(res1.status).toBe(201);
    expect(res1.body.user.email).toBe("sara@example.com");
    expect(res1.body.completion_percent).toBe(10); // default nationality = Pakistan

    const resDup = await request(app).post("/api/auth/register").send({
      full_name: "Sara Duplicate",
      email: "sara@example.com",
      password: "Password123",
    });
    expect(resDup.status).toBe(409);
  });

  it("handles login success, login failure, and logout", async () => {
    const app = makeApp();
    await request(app).post("/api/auth/register").send({
      full_name: "Ali Khan",
      email: "ali@example.com",
      password: "Password123",
    });

    const badLogin = await request(app).post("/api/auth/login").send({
      email: "ali@example.com",
      password: "WrongPassword1",
    });
    expect(badLogin.status).toBe(401);

    const agent = request.agent(app);
    const goodLogin = await agent.post("/api/auth/login").send({
      email: "ali@example.com",
      password: "Password123",
    });
    expect(goodLogin.status).toBe(200);

    const meRes = await agent.get("/api/me");
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe("ali@example.com");

    const logoutRes = await agent.post("/api/auth/logout");
    expect(logoutRes.status).toBe(200);

    const meAfterLogout = await agent.get("/api/me");
    expect(meAfterLogout.status).toBe(401);
  });

  it("updates student profile and recalculates completion meter", async () => {
    const app = makeApp();
    const agent = request.agent(app);

    await agent.post("/api/auth/register").send({
      full_name: "Ali Khan",
      email: "ali@example.com",
      password: "Password123",
    });

    const updateRes = await agent.put("/api/profile").send({
      nationality: "Pakistan",
      current_country: "Pakistan",
      current_degree: "Bachelor's",
      previous_qualification: "BS CS",
      score_type: "cgpa",
      score_scale: 4.0,
      score_value: 3.65,
      field_of_study: "Computer Science",
      graduation_year: 2025,
      english_test: "IELTS",
      english_score: 7.5,
      preferred_destination: "Germany",
      budget_amount: 12000,
      budget_currency: "USD",
    });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.completion_percent).toBe(100);
    expect(updateRes.body.profile.preferred_destination).toBe("Germany");
  });

  it("keeps unsent profile fields on a partial update", async () => {
    const app = makeApp();
    const agent = request.agent(app);
    await agent.post("/api/auth/register").send({
      full_name: "Partial User",
      email: "partial@example.com",
      password: "Password123",
    });

    const first = await agent.put("/api/profile").send({ field_of_study: "Physics", english_test: "IELTS" });
    expect(first.status).toBe(200);

    const second = await agent.put("/api/profile").send({ budget_amount: 9000 });
    expect(second.status).toBe(200);
    expect(second.body.profile.field_of_study).toBe("Physics");
    expect(second.body.profile.english_test).toBe("IELTS");
    expect(second.body.profile.budget_amount).toBe(9000);
  });

  it("rejects unknown profile fields", async () => {
    const app = makeApp();
    const agent = request.agent(app);
    await agent.post("/api/auth/register").send({
      full_name: "Strict User",
      email: "strict@example.com",
      password: "Password123",
    });
    const res = await agent.put("/api/profile").send({ user_id: 999 });
    expect(res.status).toBe(400);
  });

  it("tells the student exactly why registration was rejected", async () => {
    const res = await request(makeApp()).post("/api/auth/register").send({
      full_name: "Shayan",
      email: "shayan@example.com",
      password: "abcdefgh",
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Password must contain at least one number.");
  });
});
