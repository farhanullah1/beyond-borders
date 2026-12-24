import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import request from "supertest";
import session from "express-session";
import argon2 from "argon2";

process.env.SECRET_KEY = "test_secret_key_for_vitest_only";

// ---- in-memory Prisma: users, audit log and app settings ------------------------------------
type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const users: Row[] = [];
const audit: Row[] = [];
const settings = new Map<string, unknown>();

vi.mock("../src/db/prisma.js", () => ({
  prisma: {
    user: {
      findUnique: async ({ where }: Row) => users.find((u) => (where.id ? u.id === where.id : u.email === where.email)) ?? null,
      update: async ({ where, data }: Row) => Object.assign(users.find((u) => u.id === where.id)!, data),
    },
    auditLog: { create: async ({ data }: Row) => (audit.push(data), data) },
    appSetting: {
      findUnique: async ({ where }: Row) => (settings.has(where.key) ? { key: where.key, value: settings.get(where.key) } : null),
      upsert: async ({ where, create, update }: Row) => {
        settings.set(where.key, settings.has(where.key) ? update.value : create.value);
        return { key: where.key, value: settings.get(where.key) };
      },
      deleteMany: async ({ where }: Row) => ({ count: settings.delete(where.key) ? 1 : 0 }),
    },
  },
}));
vi.mock("express-rate-limit", () => ({ default: () => (_req: unknown, _res: unknown, next: () => void) => next() }));

const { createApp } = await import("../src/app.js");
const keys = await import("../src/services/aiKeys.js");
const { restartAiAssistant } = await import("../src/services/aiProcess.js");

const GEMINI_KEY = "AIzaSyD-test-key-0123456789abcdefghijk";
let hash = "";
async function loginAs(role: "admin" | "student") {
  hash ||= await argon2.hash("Password123", { type: argon2.argon2id });
  const email = `${role}@bb.test`;
  if (!users.some((u) => u.email === email)) {
    users.push({ id: users.length + 1, full_name: role, email, password_hash: hash, role, is_suspended: false, suspended_reason: null, created_at: new Date(), profile: null });
  }
  const agent = request.agent(createApp({ sessionStore: new session.MemoryStore() }));
  await agent.post("/api/auth/login").send({ email, password: "Password123" });
  return agent;
}

const okFetch = vi.fn(async () => new Response("{}", { status: 200 }));

beforeEach(() => {
  audit.length = 0;
  settings.clear();
  okFetch.mockClear();
  vi.stubGlobal("fetch", okFetch);
});
afterEach(() => vi.unstubAllGlobals());

describe("AI key storage", () => {
  it("encrypts the key and only reveals its last four characters", async () => {
    const info = await keys.saveAiKey("gemini", GEMINI_KEY, "admin@bb.test");
    expect(info).toMatchObject({ provider: "gemini", label: "Gemini (Google)", last4: "hijk" });
    const stored = JSON.stringify(settings.get("ai_key"));
    expect(stored).not.toContain(GEMINI_KEY);
    expect(stored).not.toContain("SyD-test");
    expect((await keys.getSavedAiKey())?.key).toBe(GEMINI_KEY);
  });

  it("refuses a tampered key instead of returning garbage", async () => {
    await keys.saveAiKey("gemini", GEMINI_KEY, null);
    const sealed = settings.get("ai_key") as Row;
    settings.set("ai_key", { ...sealed, data: Buffer.from("not the same bytes!").toString("base64") });
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await keys.getSavedAiKey()).toBeNull();
    spy.mockRestore();
  });

  it("reports a key set on Render without revealing it", () => {
    process.env.GEMINI_API_KEY = "AIza-from-render-1234567890abcdWXYZ";
    try {
      expect(keys.environmentAiKey()).toEqual({ provider: "gemini", label: "Gemini (Google)", last4: "WXYZ" });
    } finally {
      delete process.env.GEMINI_API_KEY;
    }
  });
});

describe("Checking a key with the AI service", () => {
  const reply = (status: number) => (async () => new Response("{}", { status })) as unknown as typeof fetch;

  it("accepts, rejects or flags a key from the service's answer", async () => {
    expect((await keys.testAiKey("gemini", GEMINI_KEY, reply(200))).result).toBe("valid");
    expect((await keys.testAiKey("gemini", GEMINI_KEY, reply(400))).ok).toBe(false);
    expect((await keys.testAiKey("xai", "xai-123456789012345678901", reply(401))).result).toBe("rejected");
    expect((await keys.testAiKey("gemini", GEMINI_KEY, reply(429))).result).toBe("limited");
    const offline = (async () => { throw new Error("offline"); }) as unknown as typeof fetch;
    expect(await keys.testAiKey("gemini", GEMINI_KEY, offline)).toMatchObject({ ok: true, result: "unknown" });
  });

  it("sends the key only to the provider's own address", async () => {
    const seen: { url: string; headers: Record<string, string> }[] = [];
    const spy = (async (url: string, init: RequestInit) => {
      seen.push({ url, headers: init.headers as Record<string, string> });
      return new Response("{}", { status: 200 });
    }) as unknown as typeof fetch;
    await keys.testAiKey("gemini", GEMINI_KEY, spy);
    expect(seen[0].url.startsWith("https://generativelanguage.googleapis.com/")).toBe(true);
    expect(seen[0].url).not.toContain(GEMINI_KEY); // in a header, not the address
    expect(seen[0].headers["x-goog-api-key"]).toBe(GEMINI_KEY);
  });
});

describe("Admin console: AI assistant key", () => {
  it("is for admins only", async () => {
    const student = await loginAs("student");
    expect((await student.get("/api/admin/assistant")).status).toBe(403);
    expect((await student.put("/api/admin/assistant/key").send({ provider: "gemini", api_key: GEMINI_KEY })).status).toBe(403);
  });

  it("saves a working key, never sends it back and logs the change without it", async () => {
    const admin = await loginAs("admin");
    const res = await admin.put("/api/admin/assistant/key").send({ provider: "gemini", api_key: GEMINI_KEY });
    expect(res.status).toBe(200);
    expect(res.body.saved).toMatchObject({ provider: "gemini", last4: "hijk", saved_by: "admin@bb.test" });
    expect(res.body.test.result).toBe("valid");
    expect(JSON.stringify(res.body)).not.toContain(GEMINI_KEY);

    const info = await admin.get("/api/admin/assistant");
    expect(info.status).toBe(200);
    expect(info.body.saved.last4).toBe("hijk");
    expect(info.body.providers.map((p: Row) => p.key)).toContain("gemini");
    expect(JSON.stringify(info.body)).not.toContain(GEMINI_KEY);

    const log = audit.find((a) => a.target_id === "ai_key")!;
    expect(log.details).toMatchObject({ provider: "gemini", ending: "hijk", check: "valid" });
    expect(JSON.stringify(audit)).not.toContain(GEMINI_KEY);
  });

  it("explains bad input and keys the service rejects, and saves nothing", async () => {
    const admin = await loginAs("admin");
    const short = await admin.put("/api/admin/assistant/key").send({ provider: "gemini", api_key: "AIza123" });
    expect(short.status).toBe(400);
    expect(short.body.error).toMatch(/too short/);
    expect((await admin.put("/api/admin/assistant/key").send({ provider: "gemini", api_key: `${GEMINI_KEY} extra` })).body.error).toMatch(/no spaces/);
    expect((await admin.put("/api/admin/assistant/key").send({ provider: "bard", api_key: GEMINI_KEY })).status).toBe(400);

    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 400 })));
    const rejected = await admin.put("/api/admin/assistant/key").send({ provider: "gemini", api_key: GEMINI_KEY });
    expect(rejected.status).toBe(400);
    expect(rejected.body.error).toMatch(/didn't accept this key/);
    expect(settings.has("ai_key")).toBe(false);
  });

  it("removes the key", async () => {
    const admin = await loginAs("admin");
    await admin.put("/api/admin/assistant/key").send({ provider: "gemini", api_key: GEMINI_KEY });
    const res = await admin.delete("/api/admin/assistant/key");
    expect(res.status).toBe(200);
    expect(res.body.removed).toBe(true);
    expect(settings.has("ai_key")).toBe(false);
    expect((await admin.get("/api/admin/assistant")).body.saved).toBeNull();
  });

  it("says when the assistant isn't run by this server, so it can't be restarted here", () => {
    expect(restartAiAssistant()).toBe(false);
  });
});
