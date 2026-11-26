import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import session from "express-session";
import argon2 from "argon2";
import {
  buildEmailDraft,
  buildProfessorWhere,
  parseProfessorFilters,
  serializeProfessor,
  EMAIL_DISCLAIMER,
} from "../src/services/professors.js";

process.env.SECRET_KEY = "test_secret_key_for_vitest_only";

const prof = {
  name: "Dr. Demo Amira Hassan",
  university: { name: "Technical University of Munich (TUM)" },
  research_areas: [{ field_name: "Computer Vision" }, { field_name: "Machine Learning" }],
};

const student = {
  full_name: "Ali Khan",
  current_degree: "Bachelor's",
  previous_qualification: "BS Computer Science - FAST-NUCES",
  field_of_study: "Computer Science",
  score_type: "cgpa",
  score_scale: 4,
  score_value: 3.65,
};

describe("Module 5: professor filters", () => {
  it("parses filters and rejects bad university ids", () => {
    expect(parseProfessorFilters({ q: " vision ", university_id: "3", open_only: "true" })).toEqual({
      q: "vision", country: "", universityId: 3, area: "", openOnly: true,
    });
    expect(parseProfessorFilters({ university_id: "-2" }).universityId).toBeNull();
    expect(parseProfessorFilters({ university_id: "x" }).universityId).toBeNull();
  });

  it("hides demo profiles unless allowed", () => {
    const empty = parseProfessorFilters({});
    expect(buildProfessorWhere(empty, false)).toEqual({ AND: [{ is_demo: false }] });
    expect(buildProfessorWhere(empty, true)).toEqual({});
  });

  it("searches names, departments, labs, universities and research areas", () => {
    const where = buildProfessorWhere(parseProfessorFilters({ q: "robot" }), true) as { AND: Array<{ OR: unknown[] }> };
    expect(where.AND[0].OR).toHaveLength(5);
  });

  it("filters by country through the university", () => {
    const where = buildProfessorWhere(parseProfessorFilters({ country: "Germany" }), true);
    expect(where).toEqual({ AND: [{ university: { country: { equals: "Germany", mode: "insensitive" } } }] });
  });

  it("marks never-verified profiles for review", () => {
    expect(serializeProfessor({ name: "X", last_verified_at: null, next_review_date: null }).needs_review).toBe(true);
  });
});

describe("Module 5: email draft", () => {
  it("uses the student's real profile and the professor's surname", () => {
    const d = buildEmailDraft(prof, student, { purpose: "PhD student", intake: "Fall 2027", paper_title: "", background: "" });
    expect(d.body).toMatch(/^Dear Professor Hassan,/);
    expect(d.body).toContain("Ali Khan");
    expect(d.body).toContain("BS Computer Science - FAST-NUCES in Computer Science (CGPA 3.65/4)");
    expect(d.body).toContain("Technical University of Munich (TUM)");
    expect(d.subject).toBe("Prospective PhD student for Fall 2027: Ali Khan");
  });

  it("never claims the student read or was inspired by a paper", () => {
    const withPaper = buildEmailDraft(prof, student, { purpose: "", intake: "", paper_title: "Learning Depth", background: "" });
    expect(withPaper.body).toContain('I read your paper "Learning Depth". [Write one or two honest sentences');
    expect(withPaper.body.toLowerCase()).not.toContain("inspired");
    const noPaper = buildEmailDraft(prof, student, { purpose: "", intake: "", paper_title: "", background: "" });
    expect(noPaper.body).toContain("[Mention one of the professor's recent papers");
  });

  it("leaves clear placeholders for a visitor who isn't logged in", () => {
    const d = buildEmailDraft(prof, null, { purpose: "", intake: "", paper_title: "", background: "" });
    expect(d.body).toContain("[Your full name]");
    expect(d.body).toContain("[intake, e.g. Fall 2027]");
  });

  it("strips line breaks from form input so it can't break the layout", () => {
    const d = buildEmailDraft(prof, student, { purpose: "PhD\n\nBcc: x@y.com", intake: "Fall\r\n2027", paper_title: "", background: "" });
    expect(d.subject).not.toMatch(/[\r\n]/);
  });

  it("shows percentages correctly", () => {
    const d = buildEmailDraft(prof, { ...student, score_type: "percentage", score_scale: 100, score_value: 82 }, {
      purpose: "", intake: "", paper_title: "", background: "",
    });
    expect(d.body).toContain("(82%)");
  });

  it("always includes the never-sent disclaimer", () => {
    expect(buildEmailDraft(prof, null, { purpose: "", intake: "", paper_title: "", background: "" }).disclaimer).toBe(EMAIL_DISCLAIMER);
  });
});

// ------------------------------------------------------------------ API routes

const passwordHash = await argon2.hash("Password123", { type: argon2.argon2id });
const users = [{ id: 1, full_name: "Ali Khan", email: "ali@example.com", password_hash: passwordHash, created_at: new Date() }];

const demoProf = {
  id: 5,
  ...prof,
  public_email: "amira.hassan@example.com",
  is_demo: true,
  last_verified_at: null,
  next_review_date: null,
  publications: [],
};

const db = { findMany: vi.fn(), findFirst: vi.fn(), userFindUnique: vi.fn() };

vi.mock("../src/db/prisma.js", () => ({
  prisma: {
    user: {
      findUnique: async (args: { where: { email?: string; id?: number }; select?: unknown }) => {
        if (args.select) return db.userFindUnique(args);
        const u = users.find((x) => (args.where.email ? x.email === args.where.email : x.id === args.where.id));
        return u ? { ...u, profile: null } : null;
      },
    },
    professor: { findMany: (a: unknown) => db.findMany(a), findFirst: (a: unknown) => db.findFirst(a) },
  },
}));

const { createApp } = await import("../src/app.js");
const makeApp = () => createApp({ sessionStore: new session.MemoryStore() });

describe("Module 5: Professor Finder API", () => {
  beforeEach(() => {
    Object.values(db).forEach((m) => m.mockReset());
    db.findMany.mockResolvedValue([demoProf]);
    db.findFirst.mockResolvedValue(demoProf);
    db.userFindUnique.mockResolvedValue({ full_name: "Ali Khan", profile: { ...student, full_name: undefined } });
  });

  it("lists professors publicly, including demo profiles outside production", async () => {
    const res = await request(makeApp()).get("/api/professors?open_only=true");
    expect(res.status).toBe(200);
    expect(res.body.data[0].needs_review).toBe(true);
    expect(db.findMany.mock.calls[0][0].where.AND).not.toContainEqual({ is_demo: false });
  });

  it("returns 404 for unknown or invalid ids", async () => {
    db.findFirst.mockResolvedValue(null);
    expect((await request(makeApp()).get("/api/professors/99")).status).toBe(404);
    expect((await request(makeApp()).get("/api/professors/abc")).status).toBe(404);
  });

  it("drafts an email for a visitor with placeholders", async () => {
    const res = await request(makeApp()).post("/api/professors/5/email-draft").send({ intake: "Fall 2027" });
    expect(res.status).toBe(200);
    expect(res.body.body).toContain("[Your full name]");
    expect(res.body.to).toBe("amira.hassan@example.com");
    expect(res.body.is_demo).toBe(true);
  });

  it("uses the logged-in student's profile, not names sent in the request", async () => {
    const agent = request.agent(makeApp());
    await agent.post("/api/auth/login").send({ email: "ali@example.com", password: "Password123" });
    const res = await agent.post("/api/professors/5/email-draft").send({ purpose: "PhD student" });
    expect(res.status).toBe(200);
    expect(res.body.body).toContain("Ali Khan");
    expect(db.userFindUnique.mock.calls[0][0].where).toEqual({ id: 1 });

    const sneaky = await agent.post("/api/professors/5/email-draft").send({ student_name: "Someone Else" });
    expect(sneaky.status).toBe(400);
  });

  it("rejects over-long input", async () => {
    const res = await request(makeApp()).post("/api/professors/5/email-draft").send({ background: "x".repeat(1300) });
    expect(res.status).toBe(400);
  });
});
