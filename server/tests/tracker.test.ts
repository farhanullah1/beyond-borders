import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import session from "express-session";
import argon2 from "argon2";
import {
  createSchema,
  serializeApplication,
  trackerMetrics,
  updateSchema,
  urgencyFor,
  withSubmissionDate,
} from "../src/services/tracker.js";

process.env.SECRET_KEY = "test_secret_key_for_vitest_only";

const d = (iso: string) => new Date(`${iso}T00:00:00Z`);
const TODAY = d("2026-11-26");

describe("Module 8: tracker rules", () => {
  it("colours deadlines by urgency", () => {
    expect(urgencyFor(d("2026-11-30"), "Planning", TODAY)).toEqual({ days_left: 4, urgency: "urgent" });
    expect(urgencyFor(d("2026-12-20"), "Planning", TODAY).urgency).toBe("soon");
    expect(urgencyFor(d("2027-03-01"), "Planning", TODAY).urgency).toBe("later");
    expect(urgencyFor(d("2026-11-20"), "Planning", TODAY).urgency).toBe("passed");
    expect(urgencyFor(null, "Planning", TODAY).urgency).toBe("none");
  });

  it("stops warning once an application is sent or decided (old app kept warning)", () => {
    expect(urgencyFor(d("2026-11-28"), "Submitted", TODAY).urgency).toBe("done");
    expect(urgencyFor(d("2026-11-20"), "Rejected", TODAY).urgency).toBe("done");
  });

  it("counts metrics, including missed deadlines", () => {
    const m = trackerMetrics(
      [
        { status: "Planning", application_deadline: d("2026-11-28") },
        { status: "Documents Pending", application_deadline: d("2026-11-01") },
        { status: "Submitted", application_deadline: d("2026-11-27") },
        { status: "Accepted", application_deadline: null },
      ],
      TODAY
    );
    expect(m).toEqual({ total: 4, in_progress: 2, submitted: 2, accepted: 1, urgent_deadlines: 1, missed_deadlines: 1 });
  });

  it("records today's date when an application becomes Submitted", () => {
    expect(withSubmissionDate<{ status: string; submission_date?: Date | null }>({ status: "Submitted" }, null, TODAY).submission_date).toEqual(TODAY);
    expect(withSubmissionDate<{ status: string; submission_date?: Date | null }>({ status: "Submitted" }, d("2026-10-01"), TODAY).submission_date).toBeUndefined();
    expect(withSubmissionDate<{ status: string; submission_date?: Date | null }>({ status: "Planning" }, null, TODAY).submission_date).toBeUndefined();
  });

  it("needs a programme and either a listed or typed university", () => {
    expect(createSchema.safeParse({ program_name: "M.Sc. AI" }).success).toBe(false);
    expect(createSchema.safeParse({ program_name: "M.Sc. AI", university_id: 1 }).success).toBe(true);
    expect(createSchema.safeParse({ program_name: "M.Sc. AI", custom_university_name: "KTH" }).success).toBe(true);
  });

  it("rejects bad dates, unknown statuses and unsafe links", () => {
    const base = { program_name: "M.Sc. AI", university_id: 1 };
    expect(createSchema.safeParse({ ...base, application_deadline: "2026-02-30" }).success).toBe(false);
    expect(createSchema.safeParse({ ...base, application_deadline: "next week" }).success).toBe(false);
    expect(createSchema.safeParse({ ...base, status: "Bribed" }).success).toBe(false);
    expect(createSchema.safeParse({ ...base, portal_url: "javascript:alert(1)" }).success).toBe(false);
    expect(createSchema.safeParse({ ...base, portal_url: "https://campus.tum.de" }).success).toBe(true);
  });

  it("never accepts a user_id from the browser", () => {
    expect(updateSchema.safeParse({ user_id: 2 }).success).toBe(false);
    expect(createSchema.safeParse({ program_name: "X", university_id: 1, user_id: 2 }).success).toBe(false);
  });

  it("serializes the checklist and the university name", () => {
    const out = serializeApplication(
      {
        application_deadline: d("2026-12-01"),
        scholarship_deadline: null,
        submission_date: null,
        status: "Planning",
        checklist: [{ name: "CV", done: true }, { name: "SOP", done: false }],
        custom_university_name: "KTH Royal Institute of Technology",
        university: null,
      },
      TODAY
    );
    expect(out.university_name).toBe("KTH Royal Institute of Technology");
    expect(out.checklist_done).toBe(1);
    expect(out.application_deadline).toBe("2026-12-01");
  });
});

// ------------------------------------------------------------------ API routes

const passwordHash = await argon2.hash("Password123", { type: argon2.argon2id });
const users = [
  { id: 1, full_name: "Ali Khan", email: "ali@example.com", password_hash: passwordHash, created_at: new Date() },
  { id: 2, full_name: "Sara Ahmed", email: "sara@example.com", password_hash: passwordHash, created_at: new Date() },
];

type Row = Record<string, unknown> & { id: number; user_id: number };
let rows: Row[] = [];
let nextId = 1;

const baseRow = (over: Partial<Row>): Row => ({
  id: nextId++,
  user_id: 1,
  university_id: 1,
  custom_university_name: null,
  program_name: "M.Sc. Informatics",
  status: "Planning",
  application_deadline: null,
  scholarship_deadline: null,
  submission_date: null,
  checklist: [],
  university: { id: 1, name: "TUM", country: "Germany" },
  ...over,
});

vi.mock("../src/db/prisma.js", () => ({
  prisma: {
    user: {
      findUnique: async ({ where }: { where: { email?: string; id?: number } }) => {
        const u = users.find((x) => (where.email ? x.email === where.email : x.id === where.id));
        return u ? { ...u, profile: null } : null;
      },
    },
    university: { findUnique: async ({ where }: { where: { id: number } }) => (where.id <= 8 ? { id: where.id } : null) },
    studentApplication: {
      findMany: async ({ where }: { where: { user_id: number } }) => rows.filter((r) => r.user_id === where.user_id),
      findFirst: async ({ where }: { where: { id: number; user_id: number } }) =>
        rows.find((r) => r.id === where.id && r.user_id === where.user_id) ?? null,
      create: async ({ data }: { data: Row }) => {
        const r = baseRow({ ...data });
        rows.push(r);
        return r;
      },
      update: async ({ where, data }: { where: { id: number }; data: Partial<Row> }) => {
        const r = rows.find((x) => x.id === where.id)!;
        Object.assign(r, data);
        return r;
      },
      delete: async ({ where }: { where: { id: number } }) => {
        rows = rows.filter((x) => x.id !== where.id);
        return {};
      },
    },
  },
}));

const { createApp } = await import("../src/app.js");
const makeApp = () => createApp({ sessionStore: new session.MemoryStore() });

async function as(email: string) {
  const agent = request.agent(makeApp());
  const r = await agent.post("/api/auth/login").send({ email, password: "Password123" });
  expect(r.status).toBe(200);
  return agent;
}

describe("Module 8: Application Tracker API", () => {
  beforeEach(() => {
    nextId = 1;
    rows = [baseRow({ user_id: 1, program_name: "Ali's application" }), baseRow({ user_id: 2, program_name: "Sara's application" })];
  });

  it("requires login for everything", async () => {
    const app = makeApp();
    expect((await request(app).get("/api/tracker")).status).toBe(401);
    expect((await request(app).post("/api/tracker").send({ program_name: "X", university_id: 1 })).status).toBe(401);
    expect((await request(app).get("/api/tracker/options")).status).toBe(401);
  });

  it("shows each student only their own applications (old app showed user 1's to everyone)", async () => {
    const ali = await as("ali@example.com");
    const res = await ali.get("/api/tracker");
    expect(res.body.count).toBe(1);
    expect(res.body.data[0].program_name).toBe("Ali's application");
    expect(res.body.metrics.total).toBe(1);
  });

  it("creates an application for the logged-in student with a starter checklist", async () => {
    const sara = await as("sara@example.com");
    const res = await sara.post("/api/tracker").send({ program_name: "M.Sc. Data Science", university_id: 3, status: "Submitted" });
    expect(res.status).toBe(201);
    const created = rows.find((r) => r.program_name === "M.Sc. Data Science")!;
    expect(created.user_id).toBe(2);
    expect((created.checklist as unknown[]).length).toBeGreaterThan(3);
    expect(created.submission_date).toBeInstanceOf(Date);
  });

  it("can't read, edit or delete another student's application", async () => {
    const sara = await as("sara@example.com");
    expect((await sara.patch("/api/tracker/1").send({ notes: "hacked" })).status).toBe(404);
    expect((await sara.patch("/api/tracker/1/status").send({ status: "Rejected" })).status).toBe(404);
    expect((await sara.delete("/api/tracker/1")).status).toBe(404);
    expect(rows.find((r) => r.id === 1)!.status).toBe("Planning");
  });

  it("moves a card to a new status", async () => {
    const ali = await as("ali@example.com");
    const res = await ali.patch("/api/tracker/1/status").send({ status: "Interview" });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("Interview");
    expect((await ali.patch("/api/tracker/1/status").send({ status: "Nope" })).status).toBe(400);
  });

  it("updates the checklist and won't leave an application without a university", async () => {
    const ali = await as("ali@example.com");
    const ok = await ali.patch("/api/tracker/1").send({ checklist: [{ name: "CV", done: true }] });
    expect(ok.body.data.checklist_done).toBe(1);
    const bad = await ali.patch("/api/tracker/1").send({ university_id: null, custom_university_name: "" });
    expect(bad.status).toBe(400);
  });

  it("rejects universities that don't exist", async () => {
    const ali = await as("ali@example.com");
    expect((await ali.post("/api/tracker").send({ program_name: "X", university_id: 999 })).status).toBe(400);
  });

  it("deletes the student's own application", async () => {
    const ali = await as("ali@example.com");
    expect((await ali.delete("/api/tracker/1")).status).toBe(200);
    expect(rows.some((r) => r.id === 1)).toBe(false);
  });
});
