import { describe, it, expect, beforeEach, vi } from "vitest";
import request from "supertest";
import session from "express-session";
import argon2 from "argon2";

process.env.SECRET_KEY = "test_secret_key_for_vitest_only";
process.env.ADMIN_EMAILS = "boss@bb.test";

// ---- a small in-memory stand-in for Prisma, enough for the admin routes -------------------
type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const tables: Record<string, Row[]> = { user: [], auditLog: [], country: [] };
const ids: Record<string, number> = { user: 1, auditLog: 1, country: 1 };
const executed: unknown[] = [];

function matches(row: Row, where: Row = {}): boolean {
  return Object.entries(where).every(([k, cond]) => {
    if (k === "AND") return (cond as Row[]).every((c) => matches(row, c));
    if (k === "OR") return (cond as Row[]).some((c) => matches(row, c));
    const v = row[k];
    if (cond && typeof cond === "object" && !(cond instanceof Date)) {
      if ("contains" in cond) return String(v ?? "").toLowerCase().includes(String(cond.contains).toLowerCase());
      if ("startsWith" in cond) return String(v ?? "").startsWith(cond.startsWith);
      if ("not" in cond) return v !== cond.not;
      if ("lt" in cond) return v != null && v < cond.lt;
    }
    return v === cond;
  });
}
function pick(row: Row, select?: Row) {
  if (!select) return { ...row };
  return Object.fromEntries(Object.keys(select).map((k) => [k, row[k]]));
}
function delegate(name: string, defaults: () => Row = () => ({})) {
  const t = () => tables[name];
  return {
    findUnique: async ({ where, select }: Row) => {
      const r = t().find((x) => matches(x, where));
      return r ? pick(r, select) : null;
    },
    findMany: async ({ where, select, skip = 0, take = 1000 }: Row = {}) =>
      t().filter((x) => matches(x, where)).slice(skip, skip + take).map((r) => pick(r, select)),
    count: async ({ where }: Row = {}) => t().filter((x) => matches(x, where)).length,
    create: async ({ data, select }: Row) => {
      if (name === "country" && t().some((x) => x.name === data.name)) throw Object.assign(new Error("dup"), { code: "P2002" });
      const r = { ...defaults(), ...data, id: ids[name]++ };
      t().push(r);
      return pick(r, select);
    },
    update: async ({ where, data, select }: Row) => {
      const r = t().find((x) => matches(x, where));
      if (!r) throw Object.assign(new Error("missing"), { code: "P2025" });
      Object.assign(r, data);
      return pick(r, select);
    },
    delete: async ({ where }: Row) => {
      const i = t().findIndex((x) => matches(x, where));
      return t().splice(i, 1)[0];
    },
    groupBy: async () => {
      const counts: Record<string, number> = {};
      for (const r of t()) counts[r.role] = (counts[r.role] ?? 0) + 1;
      return Object.entries(counts).map(([role, n]) => ({ role, _count: { _all: n } }));
    },
  };
}
const zeroCount = { count: async () => 0 };

vi.mock("../src/db/prisma.js", () => ({
  prisma: {
    user: delegate("user", () => ({ role: "student", is_suspended: false, suspended_reason: null, created_at: new Date(), profile: null })),
    auditLog: delegate("auditLog", () => ({ created_at: new Date() })),
    country: delegate("country", () => ({ verification_status: "Needs rechecking", is_active: true, display_order: 0 })),
    countryIntake: zeroCount, university: zeroCount, scholarship: zeroCount, scholarshipEligibility: zeroCount,
    professor: zeroCount, researchArea: zeroCount, professorPublication: zeroCount, applicationGuide: zeroCount,
    guideStep: zeroCount, requiredDocument: zeroCount, visaGuide: zeroCount, visaChecklistItem: zeroCount,
    communityPost: zeroCount, communityReply: zeroCount, communityReport: zeroCount,
    $executeRaw: async (...args: unknown[]) => {
      executed.push(args);
      return 0;
    },
  },
}));

// Rate limits are tested elsewhere; here many logins happen from one test "IP".
vi.mock("express-rate-limit", () => ({ default: () => (_req: unknown, _res: unknown, next: () => void) => next() }));

const { createApp } = await import("../src/app.js");

const PASSWORD = "Password123";
let hash = "";
async function addUser(email: string, role = "student", extra: Row = {}) {
  hash ||= await argon2.hash(PASSWORD, { type: argon2.argon2id });
  const u = { id: ids.user++, full_name: email.split("@")[0], email, password_hash: hash, role, is_suspended: false, suspended_reason: null, created_at: new Date(), profile: null, ...extra };
  tables.user.push(u);
  return u;
}
async function loginAs(email: string) {
  const agent = request.agent(createApp({ sessionStore: new session.MemoryStore() }));
  const res = await agent.post("/api/auth/login").send({ email, password: PASSWORD });
  return { agent, res };
}
const actions = () => tables.auditLog.map((a) => a.action);

beforeEach(() => {
  for (const k of Object.keys(tables)) tables[k].length = 0;
  executed.length = 0;
});

describe("Security: role-based access", () => {
  it("blocks anonymous visitors, students and moderators from admin-only areas", async () => {
    const anon = request(createApp({ sessionStore: new session.MemoryStore() }));
    expect((await anon.get("/api/admin/users")).status).toBe(401);

    await addUser("stu@bb.test");
    const { agent: stu } = await loginAs("stu@bb.test");
    expect((await stu.get("/api/admin/overview")).status).toBe(403);
    expect((await stu.get("/api/admin/content")).status).toBe(403);

    await addUser("mod@bb.test", "moderator");
    const { agent: mod } = await loginAs("mod@bb.test");
    expect((await mod.get("/api/admin/overview")).status).toBe(200);
    expect((await mod.get("/api/admin/users")).status).toBe(403);
    expect((await mod.post("/api/admin/content/countries").send({})).status).toBe(403);
    expect((await mod.get("/api/admin/audit")).status).toBe(403);
  });

  it("reads the role from the database on every request, so a demotion applies at once", async () => {
    const a = await addUser("a@bb.test", "admin");
    const { agent } = await loginAs("a@bb.test");
    expect((await agent.get("/api/admin/users")).status).toBe(200);
    a.role = "student";
    expect((await agent.get("/api/admin/users")).status).toBe(403);
  });

  it("returns the role to the browser after login", async () => {
    await addUser("mod@bb.test", "moderator");
    const { res } = await loginAs("mod@bb.test");
    expect(res.body.user.role).toBe("moderator");
    expect(res.body.user.password_hash).toBeUndefined();
  });

  it("promotes ADMIN_EMAILS to admin on first login and logs it", async () => {
    await addUser("boss@bb.test");
    const { res, agent } = await loginAs("boss@bb.test");
    expect(res.body.user.role).toBe("admin");
    expect((await agent.get("/api/admin/users")).status).toBe(200);
    expect(actions()).toContain("admin.bootstrap_admin");
  });
});

describe("Security: user management", () => {
  it("changes roles and records who did it", async () => {
    await addUser("a@bb.test", "admin");
    const s = await addUser("s@bb.test");
    const { agent } = await loginAs("a@bb.test");
    const res = await agent.patch(`/api/admin/users/${s.id}/role`).send({ role: "moderator" });
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe("moderator");
    const log = tables.auditLog.find((l) => l.action === "admin.role_changed")!;
    expect(log.actor_email).toBe("a@bb.test");
    expect(log.details).toMatchObject({ from: "student", to: "moderator" });
  });

  it("rejects unknown roles and extra fields", async () => {
    await addUser("a@bb.test", "admin");
    const s = await addUser("s@bb.test");
    const { agent } = await loginAs("a@bb.test");
    expect((await agent.patch(`/api/admin/users/${s.id}/role`).send({ role: "superadmin" })).status).toBe(400);
    expect((await agent.patch(`/api/admin/users/${s.id}/role`).send({ role: "admin", is_suspended: false })).status).toBe(400);
  });

  it("does not let admins change their own account", async () => {
    const a = await addUser("a@bb.test", "admin");
    const { agent } = await loginAs("a@bb.test");
    expect((await agent.patch(`/api/admin/users/${a.id}/role`).send({ role: "student" })).status).toBe(400);
    expect((await agent.post(`/api/admin/users/${a.id}/suspend`).send({ reason: "test" })).status).toBe(400);
  });

  it("always keeps at least one admin", async () => {
    await addUser("a@bb.test", "admin");
    const b = await addUser("b@bb.test", "admin", { is_suspended: true });
    const { agent } = await loginAs("a@bb.test");
    // b is an admin but suspended, so a is the only active admin; demoting b is fine.
    expect((await agent.patch(`/api/admin/users/${b.id}/role`).send({ role: "student" })).status).toBe(200);
    // Another active admin can be demoted because the acting admin remains.
    const c = await addUser("c@bb.test", "admin");
    expect((await agent.patch(`/api/admin/users/${c.id}/role`).send({ role: "moderator" })).status).toBe(200);
    expect(tables.user.filter((u) => u.role === "admin" && !u.is_suspended).length).toBe(1);
  });

  it("suspends a user: ends their sessions and blocks login", async () => {
    await addUser("a@bb.test", "admin");
    const s = await addUser("s@bb.test");
    const { agent: student } = await loginAs("s@bb.test");
    expect((await student.get("/api/me")).status).toBe(200);

    const { agent } = await loginAs("a@bb.test");
    expect((await agent.post(`/api/admin/users/${s.id}/suspend`).send({})).status).toBe(400); // reason needed
    const res = await agent.post(`/api/admin/users/${s.id}/suspend`).send({ reason: "Posting scams" });
    expect(res.status).toBe(200);
    expect(executed.length).toBe(1); // sessions deleted
    expect((await student.get("/api/me")).status).toBe(401); // existing cookie no longer works

    const again = await loginAs("s@bb.test");
    expect(again.res.status).toBe(403);
    expect(actions()).toEqual(expect.arrayContaining(["admin.user_suspended", "auth.login_blocked"]));

    expect((await agent.post(`/api/admin/users/${s.id}/restore`)).status).toBe(200);
    expect((await loginAs("s@bb.test")).res.status).toBe(200);
  });

  it("searches users by name or email", async () => {
    await addUser("a@bb.test", "admin");
    await addUser("hania@bb.test");
    await addUser("other@bb.test");
    const { agent } = await loginAs("a@bb.test");
    const res = await agent.get("/api/admin/users?q=HANIA");
    expect(res.body.items.map((u: Row) => u.email)).toEqual(["hania@bb.test"]);
    expect(res.body.items[0].password_hash).toBeUndefined();
  });
});

describe("Security: audit log", () => {
  it("records successful and failed logins without storing passwords", async () => {
    await addUser("s@bb.test");
    const app = createApp({ sessionStore: new session.MemoryStore() });
    await request(app).post("/api/auth/login").send({ email: "s@bb.test", password: "WrongPass999" });
    await request(app).post("/api/auth/login").send({ email: "ghost@bb.test", password: "WrongPass999" });
    await loginAs("s@bb.test");
    expect(actions()).toEqual(["auth.login_failed", "auth.login_failed", "auth.login"]);
    expect(JSON.stringify(tables.auditLog)).not.toContain("WrongPass999");
  });

  it("lets admins filter the log", async () => {
    await addUser("a@bb.test", "admin");
    const { agent } = await loginAs("a@bb.test");
    const res = await agent.get("/api/admin/audit?group=auth");
    expect(res.status).toBe(200);
    expect(res.body.items.every((i: Row) => i.action.startsWith("auth."))).toBe(true);
  });
});

describe("Dynamic content: admins manage every table", () => {
  async function admin() {
    await addUser("a@bb.test", "admin");
    return (await loginAs("a@bb.test")).agent;
  }

  it("lists every content type with its fields", async () => {
    const agent = await admin();
    const res = await agent.get("/api/admin/content");
    const keys = res.body.types.map((t: Row) => t.key);
    expect(keys).toEqual(expect.arrayContaining(["countries", "scholarships", "professors", "guides", "guide_steps", "visa_guides", "visa_checklist_items", "universities"]));
    const country = res.body.types.find((t: Row) => t.key === "countries");
    expect(country.fields.find((f: Row) => f.name === "verification_status").options).toContain("Verified");
    expect(country.fields.some((f: Row) => f.name === "id")).toBe(false);
  });

  it("creates, edits, verifies and deletes a record, logging each step", async () => {
    const agent = await admin();
    const created = await agent.post("/api/admin/content/countries").send({ name: "Norway", slug: "norway", code: "NO", official_source_url: "https://www.udir.no" });
    expect(created.status).toBe(201);
    const id = created.body.item.id;

    const edited = await agent.patch(`/api/admin/content/countries/${id}`).send({ tagline: "Free public universities", tuition_min_usd: "0" });
    expect(edited.status).toBe(200);
    expect(edited.body.item.tuition_min_usd).toBe(0);
    const upd = tables.auditLog.find((l) => l.action === "content.updated")!;
    expect(upd.details.changes.tagline).toEqual({ from: null, to: "Free public universities" });

    const verified = await agent.post(`/api/admin/content/countries/${id}/verify`);
    expect(verified.body.item.verification_status).toBe("Verified");
    expect(verified.body.item.last_verified_at).toBe(new Date().toISOString().slice(0, 10));

    expect((await agent.delete(`/api/admin/content/countries/${id}`)).status).toBe(200);
    expect(tables.country.length).toBe(0);
    const del = tables.auditLog.find((l) => l.action === "content.deleted")!;
    expect(del.details.record.name).toBe("Norway"); // full copy kept so it can be restored
    expect(actions()).toEqual(expect.arrayContaining(["content.created", "content.updated", "content.verified", "content.deleted"]));
  });

  it("validates input strictly", async () => {
    const agent = await admin();
    const post = (body: Row) => agent.post("/api/admin/content/countries").send(body);
    expect((await post({ slug: "x", code: "X" })).status).toBe(400); // name missing
    expect((await post({ name: "X", slug: "x", code: "X", id: 99 })).status).toBe(400); // can't set ids
    expect((await post({ name: "X", slug: "x", code: "X", official_source_url: "javascript:alert(1)" })).status).toBe(400);
    expect((await post({ name: "X", slug: "x", code: "X", last_verified_at: "2026-02-30" })).status).toBe(400);
    expect((await post({ name: "X", slug: "x", code: "X", verification_status: "Totally real" })).status).toBe(400);
    expect((await post({ name: "X".repeat(101), slug: "x", code: "X" })).status).toBe(400);
  });

  it("explains duplicates and unknown types clearly", async () => {
    const agent = await admin();
    await agent.post("/api/admin/content/countries").send({ name: "Italy", slug: "italy", code: "IT" });
    const dup = await agent.post("/api/admin/content/countries").send({ name: "Italy", slug: "italy-2", code: "IT" });
    expect(dup.status).toBe(409);
    expect((await agent.get("/api/admin/content/users")).status).toBe(404);
    expect((await agent.get("/api/admin/content/__proto__")).status).toBe(404);
    expect((await agent.get("/api/admin/content/countries/abc")).status).toBe(404);
  });

  it("shows records that need checking in the overview", async () => {
    const agent = await admin();
    await agent.post("/api/admin/content/countries").send({ name: "Spain", slug: "spain", code: "ES" });
    const res = await agent.get("/api/admin/overview");
    expect(res.body.content.countries).toMatchObject({ total: 1, needs_review: 1 });
    expect(res.body.users.by_role.admin).toBe(1);
  });
});
