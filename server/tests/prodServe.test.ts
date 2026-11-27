import { describe, it, expect, vi } from "vitest";
import request from "supertest";
import session from "express-session";

process.env.SECRET_KEY = "test_secret_key_for_vitest_only";
process.env.NODE_ENV = "production";
vi.mock("../src/db/prisma.js", () => ({ prisma: {} }));
const { existsSync } = await import("node:fs");
const { createApp } = await import("../src/app.js");
const built = existsSync("../client/dist/index.html");

describe.skipIf(!built)("Production: one address for site and API", () => {
  it("serves the website, deep links and assets, and keeps /api as JSON", async () => {
    const app = createApp({ sessionStore: new session.MemoryStore() });
    for (const p of ["/", "/admin/content", "/scholarships/5"]) {
      const r = await request(app).get(p);
      expect(r.status).toBe(200);
      expect(r.text).toContain('id="root"');
    }
    expect((await request(app).get("/api/health")).body.status).toBe("ok");
    const missing = await request(app).get("/api/does-not-exist");
    expect(missing.status).toBe(404);
    expect(missing.body.error).toBe("Not found.");
    const asset = (await request(app).get("/")).text.match(/src="(\/assets\/[^"]+)"/)![1];
    expect((await request(app).get(asset)).status).toBe(200);
  });
});
