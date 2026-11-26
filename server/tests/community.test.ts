import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import session from "express-session";
import argon2 from "argon2";
import { canView, parseListQuery, serializeAuthored, TEAM_EMAIL } from "../src/services/community.js";

process.env.SECRET_KEY = "test_secret_key_for_vitest_only";
process.env.MODERATOR_EMAILS = "mod@example.com";

describe("Module 11: community rules", () => {
  it("parses list queries safely", () => {
    expect(parseListQuery({ page: "-3", per_page: "500", sort: "evil", category: "Nope" })).toMatchObject({
      page: 1, perPage: 50, sort: "recent", category: "",
    });
  });

  it("shows held content only to its author and moderators", () => {
    const held = { status: "pending_review", user_id: 1 };
    expect(canView(held, 1, false)).toBe(true);
    expect(canView(held, 2, false)).toBe(false);
    expect(canView(held, null, false)).toBe(false);
    expect(canView(held, 2, true)).toBe(true);
    expect(canView({ status: "removed", user_id: 1 }, 1, false)).toBe(false);
  });

  it("never exposes emails or internal flags publicly", () => {
    const out = serializeAuthored(
      { status: "approved", user_id: 1, author: { full_name: "Ali Raza Khan", email: "ali@example.com" }, risk_flags: ["x"], moderation_note: "n" },
      { viewerId: null, isModerator: false }
    );
    expect(out.author_name).toBe("Ali K.");
    expect(JSON.stringify(out)).not.toContain("ali@example.com");
    expect(out).not.toHaveProperty("risk_flags");
    expect(out).not.toHaveProperty("moderation_note");
    const team = serializeAuthored(
      { status: "approved", user_id: 9, author: { full_name: "Beyond Borders Team", email: TEAM_EMAIL } },
      { viewerId: null, isModerator: false }
    );
    expect(team.is_team).toBe(true);
  });
});

// ------------------------------------------------------------------ API (in-memory database)

const hash = await argon2.hash("Password123", { type: argon2.argon2id });
const users = [
  { id: 1, full_name: "Ali Khan", email: "ali@example.com", password_hash: hash, created_at: new Date() },
  { id: 2, full_name: "Sara Ahmed", email: "sara@example.com", password_hash: hash, created_at: new Date() },
  { id: 3, full_name: "Omar Farooq", email: "omar@example.com", password_hash: hash, created_at: new Date() },
  { id: 4, full_name: "Hina Malik", email: "hina@example.com", password_hash: hash, created_at: new Date() },
  { id: 5, full_name: "Mod Erator", email: "mod@example.com", password_hash: hash, created_at: new Date() },
];

type Rec = Record<string, unknown> & { id: number };
let posts: Rec[] = [];
let replies: Rec[] = [];
let reports: Rec[] = [];
let votes: Rec[] = [];
let seq = 100;
const author = (id: unknown) => {
  const u = users.find((x) => x.id === id);
  return u ? { full_name: u.full_name, email: u.email } : null;
};

vi.mock("../src/db/prisma.js", () => ({
  prisma: {
    user: {
      findUnique: async ({ where }: { where: { email?: string; id?: number } }) => {
        const u = users.find((x) => (where.email ? x.email === where.email : x.id === where.id));
        return u ? { ...u, profile: null } : null;
      },
    },
    country: { findFirst: async () => null, findMany: async () => [] },
    university: { findMany: async () => [{ official_website: "https://www.tum.de/en/" }], findUnique: async () => null },
    communityPost: {
      count: async ({ where }: { where: Rec }) =>
        posts.filter((p) => (where.user_id ? p.user_id === where.user_id : p.status === "approved")).length,
      findMany: async () => posts.filter((p) => p.status === "approved").map((p) => ({ ...p, author: author(p.user_id), _count: { replies: 0 } })),
      findFirst: async ({ where }: { where: { user_id: number; title: { equals: string } } }) =>
        posts.find((p) => p.user_id === where.user_id && String(p.title).toLowerCase() === where.title.equals.toLowerCase()) ?? null,
      findUnique: async ({ where, include }: { where: { id: number }; include?: unknown }) => {
        const p = posts.find((x) => x.id === where.id);
        if (!p) return null;
        return include
          ? { ...p, author: author(p.user_id), university: null, replies: replies.filter((r) => r.post_id === p.id).map((r) => ({ ...r, author: author(r.user_id) })) }
          : p;
      },
      create: async ({ data }: { data: Rec }) => {
        const p = { ...data, id: seq++, created_at: new Date(), helpful_count: 0 };
        posts.push(p);
        return p;
      },
      update: async ({ where, data }: { where: { id: number }; data: Rec }) => Object.assign(posts.find((x) => x.id === where.id)!, data),
    },
    communityReply: {
      count: async () => 0,
      findUnique: async ({ where }: { where: { id: number } }) => {
        const r = replies.find((x) => x.id === where.id);
        return r ? { ...r, post: posts.find((p) => p.id === r.post_id) } : null;
      },
      create: async ({ data }: { data: Rec }) => {
        const r = { ...data, id: seq++ };
        replies.push(r);
        return r;
      },
      update: async ({ where, data }: { where: { id: number }; data: Rec }) => Object.assign(replies.find((x) => x.id === where.id)!, data),
      findMany: async () => [],
    },
    communityReport: {
      findUnique: async ({ where }: { where: { reporter_id_target_type_target_id: Rec } }) => {
        const k = where.reporter_id_target_type_target_id;
        return reports.find((r) => r.reporter_id === k.reporter_id && r.target_type === k.target_type && r.target_id === k.target_id) ?? null;
      },
      create: async ({ data }: { data: Rec }) => {
        const r = { ...data, id: seq++, status: "open" };
        reports.push(r);
        return r;
      },
      count: async ({ where }: { where: Rec }) =>
        reports.filter((r) => r.target_type === where.target_type && r.target_id === where.target_id && r.status === "open").length,
      findMany: async () => reports.filter((r) => r.status === "open"),
      updateMany: async ({ where, data }: { where: Rec; data: Rec }) => {
        reports.filter((r) => r.target_type === where.target_type && r.target_id === where.target_id && r.status === "open").forEach((r) => Object.assign(r, data));
        return {};
      },
    },
    postHelpful: {
      findUnique: async ({ where }: { where: { post_id_user_id: Rec } }) =>
        votes.find((v) => v.post_id === where.post_id_user_id.post_id && v.user_id === where.post_id_user_id.user_id) ?? null,
      create: async ({ data }: { data: Rec }) => votes.push({ ...data, id: seq++ }),
      delete: async ({ where }: { where: { post_id_user_id: Rec } }) => {
        votes = votes.filter((v) => !(v.post_id === where.post_id_user_id.post_id && v.user_id === where.post_id_user_id.user_id));
      },
      count: async ({ where }: { where: { post_id: number } }) => votes.filter((v) => v.post_id === where.post_id).length,
    },
  },
}));

const { createApp } = await import("../src/app.js");
const makeApp = () => createApp({ sessionStore: new session.MemoryStore() });
async function as(email: string) {
  const a = request.agent(makeApp());
  expect((await a.post("/api/auth/login").send({ email, password: "Password123" })).status).toBe(200);
  return a;
}
const good = { title: "How long does APS take?", body: "Has anyone received the APS certificate recently? How long did it take?", category: "Application Questions" };

describe("Module 11: Community API", () => {
  beforeEach(() => {
    posts = [{ id: 1, user_id: 1, title: "Ali's question", body: "A useful question about visas.", category: "Application Questions", status: "approved", created_at: new Date(), helpful_count: 0 }];
    replies = [];
    reports = [];
    votes = [];
    seq = 100;
  });

  it("lets visitors read approved posts, but not post", async () => {
    const res = await request(makeApp()).get("/api/community/posts");
    expect(res.status).toBe(200);
    expect(res.body.data[0].author_name).toBe("Ali K.");
    expect((await request(makeApp()).post("/api/community/posts").send(good)).status).toBe(401);
  });

  it("publishes an ordinary post straight away", async () => {
    const sara = await as("sara@example.com");
    const res = await sara.post("/api/community/posts").send(good);
    expect(res.status).toBe(201);
    expect(res.body.held).toBe(false);
    expect(posts.at(-1)!.user_id).toBe(2);
  });

  it("blocks scam posts with an explanation", async () => {
    const sara = await as("sara@example.com");
    const res = await sara.post("/api/community/posts").send({ ...good, body: "We offer 100% guaranteed admission, pay via Western Union" });
    expect(res.status).toBe(422);
    expect(res.body.error).toMatch(/Nobody can guarantee/);
  });

  it("holds posts with unofficial links, visible only to the author", async () => {
    const sara = await as("sara@example.com");
    const res = await sara.post("/api/community/posts").send({ ...good, body: "Great agent at https://cheap-visas.xyz, contact them for help" });
    expect(res.body.held).toBe(true);
    const id = res.body.id;
    expect((await sara.get(`/api/community/posts/${id}`)).status).toBe(200);
    expect((await (await as("omar@example.com")).get(`/api/community/posts/${id}`)).status).toBe(404);
    expect((await request(makeApp()).get(`/api/community/posts/${id}`)).status).toBe(404);
  });

  it("stops duplicate posts", async () => {
    const sara = await as("sara@example.com");
    await sara.post("/api/community/posts").send(good);
    expect((await sara.post("/api/community/posts").send(good)).status).toBe(409);
  });

  it("hides a post after 3 reports, and stops self- and repeat reports", async () => {
    const target = { target_type: "post", target_id: 1, reason: "spam" };
    expect((await (await as("ali@example.com")).post("/api/community/reports").send(target)).status).toBe(400);
    const sara = await as("sara@example.com");
    expect((await sara.post("/api/community/reports").send(target)).status).toBe(201);
    expect((await sara.post("/api/community/reports").send(target)).status).toBe(409);
    await (await as("omar@example.com")).post("/api/community/reports").send(target);
    const third = await (await as("hina@example.com")).post("/api/community/reports").send(target);
    expect(third.body.auto_hidden).toBe(true);
    expect(posts[0].status).toBe("flagged");
    expect((await request(makeApp()).get("/api/community/posts/1")).status).toBe(404);
  });

  it("counts helpful votes, but not on your own post", async () => {
    expect((await (await as("ali@example.com")).post("/api/community/posts/1/helpful")).status).toBe(400);
    const sara = await as("sara@example.com");
    expect((await sara.post("/api/community/posts/1/helpful")).body).toEqual({ helpful: true, helpful_count: 1 });
    expect((await sara.post("/api/community/posts/1/helpful")).body).toEqual({ helpful: false, helpful_count: 0 });
  });

  it("limits moderation to moderators", async () => {
    expect((await (await as("sara@example.com")).get("/api/community/moderation")).status).toBe(403);
    posts[0].status = "flagged";
    const mod = await as("mod@example.com");
    expect((await mod.get("/api/community/moderation")).status).toBe(200);
    const res = await mod.post("/api/community/moderation/post/1").send({ action: "approve", note: "Fine after review" });
    expect(res.status).toBe(200);
    expect(posts[0]).toMatchObject({ status: "approved", reviewed_by_id: 5 });
  });

  it("only allows replies on approved posts", async () => {
    const sara = await as("sara@example.com");
    expect((await sara.post("/api/community/posts/1/replies").send({ body: "Took me 6 weeks." })).status).toBe(201);
    posts[0].status = "removed";
    expect((await sara.post("/api/community/posts/1/replies").send({ body: "Hello again" })).status).toBe(404);
  });
});
