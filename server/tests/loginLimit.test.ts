import { describe, it, expect, vi } from "vitest";
import request from "supertest";
import session from "express-session";
import argon2 from "argon2";

process.env.SECRET_KEY = "test_secret_key_for_vitest_only";

const hash = await argon2.hash("RightPass123", { type: argon2.argon2id });
const users = [
  { id: 1, full_name: "Sara", email: "sara@bb.test", password_hash: hash, role: "student", is_suspended: false, created_at: new Date(), profile: null },
  { id: 2, full_name: "Omar", email: "omar@bb.test", password_hash: hash, role: "student", is_suspended: false, created_at: new Date(), profile: null },
];
vi.mock("../src/db/prisma.js", () => ({
  prisma: {
    user: {
      findUnique: async ({ where }: { where: { email?: string; id?: number } }) =>
        users.find((u) => (where.email ? u.email === where.email : u.id === where.id)) ?? null,
      update: async () => ({}),
    },
    auditLog: { create: async () => ({}) },
  },
}));

const { createApp } = await import("../src/app.js");

describe("Login attempts", () => {
  it("counts down the tries left, then pauses that account", async () => {
    const app = createApp({ sessionStore: new session.MemoryStore() });
    const wrong = () => request(app).post("/api/auth/login").send({ email: "sara@bb.test", password: "nope" });

    const lefts: number[] = [];
    for (let i = 0; i < 5; i++) {
      const r = await wrong();
      expect(r.status).toBe(401);
      lefts.push(r.body.attempts_left);
    }
    expect(lefts).toEqual([4, 3, 2, 1, 0]);

    const r1 = await request(app).post("/api/auth/login").send({ email: "sara@bb.test", password: "nope" });
    expect(r1.status).toBe(429); // sixth wrong try is refused
    const blocked = await request(app).post("/api/auth/login").send({ email: "sara@bb.test", password: "RightPass123" });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toMatch(/Try again in \d+ minute/);
    expect(blocked.body.retry_after_minutes).toBeGreaterThan(0);
  });

  it("tells the user in plain words", async () => {
    const app = createApp({ sessionStore: new session.MemoryStore() });
    const r = await request(app).post("/api/auth/login").send({ email: "omar@bb.test", password: "nope" });
    expect(r.body.error).toBe("Invalid email or password. 4 tries left before a 15-minute pause.");
  });

  it("gives the same message for unknown emails, so accounts can't be discovered", async () => {
    const app = createApp({ sessionStore: new session.MemoryStore() });
    const r = await request(app).post("/api/auth/login").send({ email: "ghost@bb.test", password: "nope" });
    expect(r.status).toBe(401);
    expect(r.body.error).toBe("Invalid email or password. 4 tries left before a 15-minute pause.");
  });

  it("does not count successful logins", async () => {
    const app = createApp({ sessionStore: new session.MemoryStore() });
    users.push({ ...users[1], id: 3, email: "lina@bb.test" });
    for (let i = 0; i < 3; i++) {
      const ok = await request(app).post("/api/auth/login").send({ email: "lina@bb.test", password: "RightPass123" });
      expect(ok.status).toBe(200);
    }
    const r = await request(app).post("/api/auth/login").send({ email: "lina@bb.test", password: "nope" });
    expect(r.body.attempts_left).toBe(4);
  });
});
