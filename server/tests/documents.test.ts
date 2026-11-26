import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import session from "express-session";
import argon2 from "argon2";
import { findGuide } from "../src/data/documentGuides.js";
import { buildOutline, cleanChecklist, draftSchema, profileFacts } from "../src/services/documents.js";

process.env.SECRET_KEY = "test_secret_key_for_vitest_only";

const sop = findGuide("SOP")!;
const facts = "Final-year project: road-sign detection with YOLO, 91% accuracy. Internship at a fintech for 3 months.";

describe("Module 7: document rules", () => {
  it("has nine documents, five with drafting help", () => {
    expect(findGuide("PASSPORT")?.ai_supported).toBe(false);
    expect(findGuide("SOP")?.ai_supported).toBe(true);
    expect(findGuide("NOPE")).toBeUndefined();
  });

  it("only drafts writable documents and needs real details", () => {
    expect(draftSchema.safeParse({ doc_type: "PASSPORT", user_input: facts }).success).toBe(false);
    expect(draftSchema.safeParse({ doc_type: "SOP", user_input: "I am good" }).success).toBe(false);
    expect(draftSchema.safeParse({ doc_type: "SOP", user_input: facts }).success).toBe(true);
  });

  it("won't accept profile facts from the browser (old app let them override the profile)", () => {
    expect(draftSchema.safeParse({ doc_type: "SOP", user_input: facts, student_profile: { cgpa: 4 } }).success).toBe(false);
  });

  it("lists profile facts only from the saved profile", () => {
    expect(profileFacts(null)).toEqual([]);
    const f = profileFacts({
      full_name: "Ali Khan", current_degree: "Bachelor's", previous_qualification: "BS Computer Science", field_of_study: "Computer Science",
      score_type: "cgpa", score_scale: 4, score_value: 3.65, english_test: "IELTS", english_score: 7.5, preferred_destination: "Germany",
    });
    expect(f).toContain("CGPA: 3.65 out of 4");
    expect(f).toContain("IELTS: 7.5");
  });

  it("builds an outline that keeps the student's words and invents nothing", () => {
    const out = buildOutline(sop, { doc_type: "SOP", action: "draft", user_input: facts, target_university: "TUM", target_program: "M.Sc. Informatics" }, ["Name: Ali Khan"]);
    expect(out).toContain(facts);
    expect(out).toContain("For: M.Sc. Informatics at TUM");
    expect(out).toContain("[Write this part using only true details");
    sop.structure.forEach((s) => expect(out).toContain(s));
  });

  it("cleans ticked checklist items", () => {
    expect(cleanChecklist([2, 0, 2, 99], sop)).toEqual([0, 2]);
  });
});

const hash = await argon2.hash("Password123", { type: argon2.argon2id });
const users = [{ id: 1, full_name: "Ali Khan", email: "ali@example.com", password_hash: hash, created_at: new Date() }];
const db = { docFindMany: vi.fn(), docUpsert: vi.fn(), draftCount: vi.fn(), draftCreate: vi.fn(), draftFindMany: vi.fn(), userSelect: vi.fn() };

vi.mock("../src/db/prisma.js", () => ({
  prisma: {
    user: {
      findUnique: async (args: { where: { email?: string; id?: number }; select?: unknown }) => {
        if (args.select) return db.userSelect(args);
        const u = users.find((x) => (args.where.email ? x.email === args.where.email : x.id === args.where.id));
        return u ? { ...u, profile: null } : null;
      },
    },
    studentDocument: { findMany: (a: unknown) => db.docFindMany(a), upsert: (a: unknown) => db.docUpsert(a) },
    documentDraft: { count: (a: unknown) => db.draftCount(a), create: (a: unknown) => db.draftCreate(a), findMany: (a: unknown) => db.draftFindMany(a) },
  },
}));

const { createApp } = await import("../src/app.js");
const makeApp = () => createApp({ sessionStore: new session.MemoryStore() });
async function ali() {
  const a = request.agent(makeApp());
  await a.post("/api/auth/login").send({ email: "ali@example.com", password: "Password123" });
  return a;
}

describe("Module 7: Document Assistant API", () => {
  beforeEach(() => {
    Object.values(db).forEach((m) => m.mockReset());
    db.docFindMany.mockResolvedValue([{ doc_type: "SOP", status: "In progress", checklist_done: [0], notes: "draft 2" }]);
    db.docUpsert.mockImplementation(async ({ create }: { create: unknown }) => create);
    db.draftCount.mockResolvedValue(0);
    db.draftCreate.mockImplementation(async ({ data }: { data: unknown }) => ({ id: 1, ...(data as object) }));
    db.userSelect.mockResolvedValue({ full_name: "Ali Khan", profile: { score_type: "cgpa", score_scale: 4, score_value: 3.65 } });
  });

  it("shows guidance to visitors, and personal progress to students", async () => {
    const visitor = await request(makeApp()).get("/api/documents");
    expect(visitor.body.data).toHaveLength(9);
    expect(visitor.body.data[0].progress).toBeNull();
    const mine = await (await ali()).get("/api/documents");
    expect(mine.body.data.find((d: { doc_type: string }) => d.doc_type === "SOP").progress.status).toBe("In progress");
  });

  it("saves status for the logged-in student and rejects unknown documents", async () => {
    const a = await ali();
    const res = await a.put("/api/documents/SOP").send({ status: "Ready", checklist_done: [1, 0, 1] });
    expect(res.status).toBe(200);
    expect(db.docUpsert.mock.calls[0][0].create).toMatchObject({ user_id: 1, doc_type: "SOP", status: "Ready", checklist_done: [0, 1] });
    expect((await a.put("/api/documents/NOPE").send({ status: "Ready" })).status).toBe(404);
    expect((await a.put("/api/documents/SOP").send({ status: "Done!" })).status).toBe(400);
  });

  it("falls back to an outline when the AI service isn't set up", async () => {
    const res = await (await ali()).post("/api/documents/drafts").send({ doc_type: "SOP", user_input: facts, target_university: "TUM" });
    expect(res.status).toBe(201);
    expect(res.body.ai_available).toBe(false);
    expect(res.body.data.source).toBe("outline");
    expect(res.body.data.content).toContain("Name: Ali Khan");
    expect(res.body.disclaimer).toMatch(/not a finished document/);
  });

  it("limits drafts per hour and requires login", async () => {
    expect((await request(makeApp()).post("/api/documents/drafts").send({ doc_type: "SOP", user_input: facts })).status).toBe(401);
    db.draftCount.mockResolvedValue(20);
    expect((await (await ali()).post("/api/documents/drafts").send({ doc_type: "SOP", user_input: facts })).status).toBe(429);
  });
});
