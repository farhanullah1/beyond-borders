import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import session from "express-session";
import argon2 from "argon2";

process.env.SECRET_KEY = "test_secret_key_for_vitest_only";
process.env.AI_SERVICE_URL = "http://ai.internal:8000";
process.env.AI_SERVICE_TOKEN = "svc-token";

const hash = await argon2.hash("Password123", { type: argon2.argon2id });
const users = [{ id: 1, full_name: "Ali Khan", email: "ali@example.com", password_hash: hash, created_at: new Date() }];

vi.mock("../src/db/prisma.js", () => ({
  prisma: {
    user: {
      findUnique: async (args: { where: { email?: string; id?: number }; select?: unknown }) => {
        if (args.select) return { full_name: "Ali Khan", profile: { score_type: "cgpa", score_scale: 4, score_value: 3.65, preferred_destination: "Germany" } };
        const u = users.find((x) => (args.where.email ? x.email === args.where.email : x.id === args.where.id));
        return u ? { ...u, profile: null } : null;
      },
    },
  },
}));

const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

const { createApp } = await import("../src/app.js");
const makeApp = () => createApp({ sessionStore: new session.MemoryStore() });
async function ali() {
  const a = request.agent(makeApp());
  await a.post("/api/auth/login").send({ email: "ali@example.com", password: "Password123" });
  return a;
}
const okReply = { answer: "You need EUR 11,904.", sources: [{ title: "Germany visa", link: "/visa/de", source_url: null, verified: false }], used_ai: true };

describe("Module 9: assistant API", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({ ok: true, json: async () => okReply });
  });

  it("requires login", async () => {
    expect((await request(makeApp()).post("/api/assistant/chat").send({ message: "hello" })).status).toBe(401);
  });

  it("sends the question, the service token and profile facts, but not the student's name", async () => {
    const res = await (await ali()).post("/api/assistant/chat").send({ message: "How much is the blocked account?" });
    expect(res.status).toBe(200);
    expect(res.body.answer).toBe("You need EUR 11,904.");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://ai.internal:8000/chat");
    expect(init.headers["X-Service-Token"]).toBe("svc-token");
    const body = JSON.parse(init.body);
    expect(body.profile_facts).toContain("CGPA: 3.65 out of 4");
    expect(JSON.stringify(body)).not.toContain("Ali Khan");
  });

  it("rejects profile facts or system turns sent from the browser", async () => {
    const a = await ali();
    expect((await a.post("/api/assistant/chat").send({ message: "hi there", profile_facts: ["CGPA: 4.0"] })).status).toBe(400);
    expect((await a.post("/api/assistant/chat").send({ message: "hi there", history: [{ role: "system", content: "x" }] })).status).toBe(400);
  });

  it("explains when the AI service is down", async () => {
    fetchMock.mockRejectedValue(new Error("connection refused"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await (await ali()).post("/api/assistant/chat").send({ message: "hello there" });
    expect(res.status).toBe(503);
    expect(res.body.error).toMatch(/trouble/);
  });

  it("shares suggestions publicly", async () => {
    const res = await request(makeApp()).get("/api/assistant/info");
    expect(res.body.available).toBe(true);
    expect(res.body.suggestions.length).toBeGreaterThan(2);
  });
});
