import { describe, it, expect, beforeEach, vi } from "vitest";
import request from "supertest";
import session from "express-session";

process.env.SECRET_KEY = "test_secret_key_for_vitest_only";
process.env.GOOGLE_CLIENT_ID = "test-client.apps.googleusercontent.com";
process.env.GOOGLE_CLIENT_SECRET = "test-secret";
process.env.PUBLIC_URL = "https://bb.example";

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const users: Row[] = [];
let nextId = 1;
const audits: string[] = [];
const matchUser = (u: Row, where: Row): boolean =>
  where.OR ? where.OR.some((w: Row) => matchUser(u, w)) : Object.entries(where).every(([k, v]) => u[k] === v);

vi.mock("../src/db/prisma.js", () => ({
  prisma: {
    user: {
      findFirst: async ({ where }: Row) => users.find((u) => matchUser(u, where)) ?? null,
      findUnique: async ({ where }: Row) => users.find((u) => (where.id ? u.id === where.id : u.email === where.email)) ?? null,
      update: async ({ where, data }: Row) => Object.assign(users.find((u) => u.id === where.id)!, data),
      create: async ({ data }: Row) => {
        const u = { ...data, id: nextId++, role: "student", is_suspended: false, created_at: new Date(), google_id: data.google_id };
        delete u.profile;
        users.push(u);
        return u;
      },
    },
    auditLog: { create: async ({ data }: Row) => audits.push(data.action) },
  },
}));
vi.mock("express-rate-limit", () => ({ default: () => (_q: unknown, _s: unknown, next: () => void) => next() }));

let googleProfile: Row = {};
const fetchMock = vi.fn(async (url: string) => {
  if (url.includes("oauth2.googleapis.com/token")) return new Response(JSON.stringify({ access_token: "at" }), { status: 200 });
  if (url.includes("userinfo")) return new Response(JSON.stringify(googleProfile), { status: 200 });
  return new Response("{}", { status: 404 });
});
vi.stubGlobal("fetch", fetchMock);

const { createApp } = await import("../src/app.js");

async function startFlow() {
  const agent = request.agent(createApp({ sessionStore: new session.MemoryStore() }));
  const start = await agent.get("/api/auth/google");
  const loc = new URL(start.headers.location);
  return { agent, start, loc, state: loc.searchParams.get("state")! };
}

beforeEach(() => {
  users.length = 0;
  audits.length = 0;
  googleProfile = { sub: "g-123", email: "Hania@Gmail.com", email_verified: true, name: "Hania Khan" };
});

describe("Continue with Google", () => {
  it("advertises that Google sign-in is available", async () => {
    const r = await request(createApp({ sessionStore: new session.MemoryStore() })).get("/api/auth/providers");
    expect(r.body).toEqual({ google: true });
  });

  it("sends the browser to Google with a random state and the right redirect", async () => {
    const { start, loc, state } = await startFlow();
    expect(start.status).toBe(302);
    expect(loc.origin).toBe("https://accounts.google.com");
    expect(loc.searchParams.get("redirect_uri")).toBe("https://bb.example/api/auth/google/callback");
    expect(loc.searchParams.get("scope")).toBe("openid email profile");
    expect(state.length).toBeGreaterThan(20);
  });

  it("creates the account from Google's verified name and email, and signs in", async () => {
    const { agent, state } = await startFlow();
    const cb = await agent.get(`/api/auth/google/callback?code=abc&state=${state}`);
    expect(cb.status).toBe(302);
    expect(cb.headers.location).toBe("/profile?welcome=1");
    expect(users[0]).toMatchObject({ email: "hania@gmail.com", full_name: "Hania Khan", google_id: "g-123" });
    const me = await agent.get("/api/me");
    expect(me.body.user.email).toBe("hania@gmail.com");
    expect(audits).toContain("auth.register");
  });

  it("links to an existing account with the same email instead of duplicating it", async () => {
    users.push({ id: 50, full_name: "Hania", email: "hania@gmail.com", password_hash: "x", role: "student", is_suspended: false, created_at: new Date(), google_id: null });
    const { agent, state } = await startFlow();
    const cb = await agent.get(`/api/auth/google/callback?code=abc&state=${state}`);
    expect(cb.headers.location).toBe("/dashboard");
    expect(users).toHaveLength(1);
    expect(users[0].google_id).toBe("g-123");
  });

  it("rejects a wrong or reused state (protects against forged logins)", async () => {
    const { agent, state } = await startFlow();
    const bad = await agent.get(`/api/auth/google/callback?code=abc&state=${state}x`);
    expect(bad.headers.location).toBe("/register?google_error=expired");
    const reused = await agent.get(`/api/auth/google/callback?code=abc&state=${state}`);
    expect(reused.headers.location).toBe("/register?google_error=expired");
    expect(users).toHaveLength(0);
  });

  it("refuses unverified Google emails and suspended accounts", async () => {
    googleProfile.email_verified = false;
    let f = await startFlow();
    expect((await f.agent.get(`/api/auth/google/callback?code=abc&state=${f.state}`)).headers.location).toBe("/register?google_error=unverified");

    googleProfile.email_verified = true;
    users.push({ id: 7, full_name: "X", email: "hania@gmail.com", password_hash: "x", role: "student", is_suspended: true, created_at: new Date(), google_id: null });
    f = await startFlow();
    expect((await f.agent.get(`/api/auth/google/callback?code=abc&state=${f.state}`)).headers.location).toBe("/login?google_error=suspended");
    expect((await f.agent.get("/api/me")).status).toBe(401);
  });

  it("handles the person cancelling on Google's page", async () => {
    const { agent, state } = await startFlow();
    const r = await agent.get(`/api/auth/google/callback?error=access_denied&state=${state}`);
    expect(r.headers.location).toBe("/register?google_error=cancelled");
  });
});
