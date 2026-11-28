import { describe, it, expect, beforeEach, vi } from "vitest";
import request from "supertest";
import session from "express-session";
import argon2 from "argon2";

process.env.SECRET_KEY = "test_secret_key_for_vitest_only";

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const files: Row[] = [];
let nextId = 1;
const hash = await argon2.hash("Password123", { type: argon2.argon2id });
const users = [
  { id: 1, full_name: "Sara Khan", email: "sara@bb.test", password_hash: hash, role: "student", is_suspended: false, created_at: new Date(), profile: null },
  { id: 2, full_name: "Omar Ali", email: "omar@bb.test", password_hash: hash, role: "student", is_suspended: false, created_at: new Date(), profile: null },
];
const pick = (r: Row, select?: Row) => (select ? Object.fromEntries(Object.keys(select).map((k) => [k, r[k]])) : r);

vi.mock("../src/db/prisma.js", () => ({
  prisma: {
    user: {
      findUnique: async ({ where }: Row) => users.find((u) => (where.email ? u.email === where.email : u.id === where.id)) ?? null,
      update: async () => ({}),
    },
    auditLog: { create: async () => ({}) },
    studentFile: {
      findMany: async ({ where, select }: Row) => files.filter((f) => f.user_id === where.user_id).map((f) => pick(f, select)),
      count: async ({ where }: Row) => files.filter((f) => f.user_id === where.user_id).length,
      create: async ({ data, select }: Row) => {
        const r = { ...data, id: nextId++, created_at: new Date() };
        files.push(r);
        return pick(r, select);
      },
      findFirst: async ({ where, select }: Row) => {
        const r = files.find((f) => f.id === where.id && f.user_id === where.user_id);
        return r ? pick(r, select) : null;
      },
      delete: async ({ where }: Row) => files.splice(files.findIndex((f) => f.id === where.id), 1)[0],
    },
  },
}));
vi.mock("express-rate-limit", () => ({ default: () => (_q: unknown, _s: unknown, next: () => void) => next() }));

const { createApp } = await import("../src/app.js");
const { detectType, cleanFileName } = await import("../src/routes/files.js");

const PDF = Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(200, 32)]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(50)]);
const EXE = Buffer.concat([Buffer.from("MZ"), Buffer.alloc(100)]);

async function login(email: string) {
  const agent = request.agent(createApp({ sessionStore: new session.MemoryStore() }));
  await agent.post("/api/auth/login").send({ email, password: "Password123" });
  return agent;
}
const upload = (agent: ReturnType<typeof request.agent>, body: Buffer, name = "transcript.pdf", category = "Transcript", type = "application/pdf") =>
  agent.post("/api/files").set("Content-Type", type).set("X-File-Name", encodeURIComponent(name)).set("X-File-Category", category).send(body);

beforeEach(() => {
  files.length = 0;
});

describe("Document uploads", () => {
  it("requires login", async () => {
    const anon = request(createApp({ sessionStore: new session.MemoryStore() }));
    expect((await anon.get("/api/files")).status).toBe(401);
    expect((await anon.post("/api/files").send(PDF)).status).toBe(401);
  });

  it("uploads, lists, downloads and deletes a PDF", async () => {
    const a = await login("sara@bb.test");
    const up = await upload(a, PDF, "My Transcript (final).pdf");
    expect(up.status).toBe(201);
    expect(up.body.data).toMatchObject({ category: "Transcript", mime_type: "application/pdf", original_name: "My Transcript (final).pdf", size_bytes: PDF.length });
    expect(up.body.data.data).toBeUndefined();

    const list = await a.get("/api/files");
    expect(list.body.data).toHaveLength(1);
    expect(list.body.limits.used_bytes).toBe(PDF.length);

    const dl = await a.get(`/api/files/${up.body.data.id}/download`).buffer(true).parse((res, cb) => {
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () => cb(null, Buffer.concat(chunks)));
    });
    expect(dl.status).toBe(200);
    expect(dl.headers["content-type"]).toBe("application/pdf");
    expect(dl.headers["content-disposition"]).toMatch(/^attachment;/);
    expect(dl.headers["x-content-type-options"]).toBe("nosniff");
    expect(Buffer.compare(dl.body as Buffer, PDF)).toBe(0);

    expect((await a.delete(`/api/files/${up.body.data.id}`)).status).toBe(200);
    expect((await a.get("/api/files")).body.data).toHaveLength(0);
  });

  it("decides the type from the file's contents, not its name", async () => {
    const a = await login("sara@bb.test");
    const fake = await upload(a, EXE, "cv.pdf");
    expect(fake.status).toBe(415);
    const png = await upload(a, PNG, "passport.pdf", "Passport", "application/pdf");
    expect(png.status).toBe(201);
    expect(png.body.data).toMatchObject({ mime_type: "image/png", original_name: "passport.png" });
  });

  it("rejects unknown categories and empty or oversized files", async () => {
    const a = await login("sara@bb.test");
    expect((await upload(a, PDF, "x.pdf", "Bank statement")).status).toBe(400);
    expect((await upload(a, Buffer.alloc(0))).status).toBe(400);
    const big = Buffer.concat([Buffer.from("%PDF-"), Buffer.alloc(5 * 1024 * 1024 + 10)]);
    const r = await upload(a, big);
    expect(r.status).toBe(413);
    expect(r.body.error).toMatch(/5 MB/);
  });

  it("keeps each student's files private", async () => {
    const sara = await login("sara@bb.test");
    const up = await upload(sara, PDF);
    const omar = await login("omar@bb.test");
    expect((await omar.get(`/api/files/${up.body.data.id}/download`)).status).toBe(404);
    expect((await omar.delete(`/api/files/${up.body.data.id}`)).status).toBe(404);
    expect((await omar.get("/api/files")).body.data).toHaveLength(0);
    expect(files).toHaveLength(1);
  });

  it("limits how many files one student keeps", async () => {
    const a = await login("sara@bb.test");
    for (let i = 0; i < 25; i++) files.push({ id: 1000 + i, user_id: 1, size_bytes: 1, category: "Other", original_name: "a.pdf", mime_type: "application/pdf", data: PDF });
    expect((await upload(a, PDF)).status).toBe(409);
  });

  it("cleans file names", () => {
    expect(cleanFileName("..%2F..%2Fetc%2Fpasswd", "pdf")).toBe(".. .. etc passwd.pdf");
    expect(cleanFileName("<script>.pdf", "png")).toBe("script.png");
    expect(cleanFileName("", "jpg")).toBe("document.jpg");
    expect(detectType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))?.mime).toBe("image/jpeg");
  });
});
