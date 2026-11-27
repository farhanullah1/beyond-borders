import { Router, type NextFunction, type Request, type Response } from "express";
import type { Prisma } from "@prisma/client";
import type { ZodError } from "zod";
import { prisma } from "../db/prisma.js";
import { env } from "../config/env.js";
import { hasRole, requireAuth } from "../middleware/auth.js";
import { audit } from "../services/audit.js";
import { hostOf, screenContent } from "../services/moderation.js";
import {
  CATEGORIES,
  LIMITS,
  REPORT_REASONS,
  SORTS,
  canView,
  moderateSchema,
  parseListQuery,
  postSchema,
  replySchema,
  reportSchema,
  serializeAuthored,
} from "../services/community.js";

// Module 11: Peer Community. Reading approved posts is public; posting, replying, voting and
// reporting need login; the moderation queue is for moderators only.
export const communityRouter = Router();

const authorSelect = { select: { full_name: true, email: true } } as const;

function viewer(req: Request) {
  return typeof req.session?.userId === "number" ? req.session.userId : null;
}

// Moderators and admins (roles from the admin console), plus legacy MODERATOR_EMAILS.
async function isModerator(userId: number | null): Promise<boolean> {
  if (!userId) return false;
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, role: true, is_suspended: true } });
  if (!u || u.is_suspended) return false;
  return hasRole(u.role, "moderator") || env.moderatorEmails.has(u.email.toLowerCase());
}

async function requireModerator(req: Request, res: Response, next: NextFunction) {
  if (!(await isModerator(viewer(req)))) {
    res.status(403).json({ error: "Only moderators can do this." });
    return;
  }
  next();
}

function invalid(res: Response, error: ZodError) {
  res.status(400).json({ error: "Please check the highlighted fields.", details: error.flatten().fieldErrors });
}

function parseId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

async function universityHosts(): Promise<Set<string>> {
  const rows = await prisma.university.findMany({ where: { official_website: { not: null } }, select: { official_website: true } });
  return new Set(rows.map((r: { official_website: string | null }) => hostOf(r.official_website ?? "")).filter(Boolean));
}

const hourAgo = () => new Date(Date.now() - 60 * 60 * 1000);

// ------------------------------------------------------------------ reading

communityRouter.get("/community/filters", async (_req: Request, res: Response) => {
  const [countries, universities] = await Promise.all([
    prisma.country.findMany({ where: { is_active: true }, select: { name: true }, orderBy: { display_order: "asc" } }),
    prisma.university.findMany({ select: { id: true, name: true, country: true }, orderBy: { name: "asc" } }),
  ]);
  res.json({
    categories: CATEGORIES,
    countries: countries.map((c: { name: string }) => c.name),
    universities,
    sorts: SORTS,
    report_reasons: Object.entries(REPORT_REASONS).map(([value, label]) => ({ value, label })),
  });
});

communityRouter.get("/community/posts", async (req: Request, res: Response) => {
  const q = parseListQuery(req.query as Record<string, unknown>);
  const where: Prisma.CommunityPostWhereInput = { status: "approved" };
  if (q.category) where.category = q.category;
  if (q.country) where.country = { equals: q.country, mode: "insensitive" };
  if (q.q) {
    const contains = { contains: q.q, mode: "insensitive" as const };
    where.OR = [{ title: contains }, { body: contains }];
  }
  if (q.sort === "unanswered") where.replies = { none: { status: "approved" } };
  const orderBy: Prisma.CommunityPostOrderByWithRelationInput[] =
    q.sort === "helpful" ? [{ helpful_count: "desc" }, { created_at: "desc" }] : [{ created_at: "desc" }];

  const [total, posts] = await Promise.all([
    prisma.communityPost.count({ where }),
    prisma.communityPost.findMany({
      where,
      orderBy,
      skip: (q.page - 1) * q.perPage,
      take: q.perPage,
      include: {
        author: authorSelect,
        university: { select: { id: true, name: true } },
        _count: { select: { replies: { where: { status: "approved" } } } },
      },
    }),
  ]);
  const me = viewer(req);
  res.json({
    total,
    page: q.page,
    pages: Math.max(1, Math.ceil(total / q.perPage)),
    data: posts.map(({ _count, body, ...p }: (typeof posts)[number]) => ({
      ...serializeAuthored(p, { viewerId: me, isModerator: false }),
      excerpt: body.length > 220 ? `${body.slice(0, 220).trimEnd()}…` : body,
      reply_count: _count.replies,
    })),
  });
});

communityRouter.get("/community/posts/:id", async (req: Request, res: Response) => {
  const id = parseId(String(req.params.id));
  const me = viewer(req);
  const mod = await isModerator(me);
  const post = id
    ? await prisma.communityPost.findUnique({
        where: { id },
        include: {
          author: authorSelect,
          university: { select: { id: true, name: true } },
          replies: { orderBy: { created_at: "asc" }, include: { author: authorSelect } },
        },
      })
    : null;
  if (!post || !canView(post, me, mod)) {
    res.status(404).json({ error: "Post not found." });
    return;
  }
  const helpful = me
    ? Boolean(await prisma.postHelpful.findUnique({ where: { post_id_user_id: { post_id: post.id, user_id: me } } }))
    : false;
  const { replies, ...rest } = post;
  res.json({
    data: {
      ...serializeAuthored(rest, { viewerId: me, isModerator: mod }),
      replies: replies
        .filter((r: (typeof replies)[number]) => canView(r, me, mod))
        .map((r: (typeof replies)[number]) => serializeAuthored(r, { viewerId: me, isModerator: mod })),
      marked_helpful: helpful,
      is_moderator: mod,
    },
  });
});

// ------------------------------------------------------------------ writing

communityRouter.post("/community/posts", requireAuth, async (req: Request, res: Response) => {
  const parsed = postSchema.safeParse(req.body ?? {});
  if (!parsed.success) return invalid(res, parsed.error);
  const me = req.session.userId!;
  let { country } = parsed.data;
  const { title, body, category, university_id } = parsed.data;

  if (country) {
    const c = await prisma.country.findFirst({ where: { name: { equals: country, mode: "insensitive" } }, select: { name: true } });
    if (!c) {
      res.status(400).json({ error: "Unknown country.", details: { country: ["Unknown country."] } });
      return;
    }
    country = c.name;
  }
  if (university_id) {
    const u = await prisma.university.findUnique({ where: { id: university_id }, select: { country: true } });
    if (!u) {
      res.status(400).json({ error: "Unknown university.", details: { university_id: ["Unknown university."] } });
      return;
    }
    if (country && country.toLowerCase() !== u.country.toLowerCase()) {
      res.status(400).json({ error: "That university is not in the selected country.", details: { university_id: ["Not in that country."] } });
      return;
    }
    country = country ?? u.country;
  }

  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const duplicate = await prisma.communityPost.findFirst({
    where: { user_id: me, title: { equals: title, mode: "insensitive" }, created_at: { gte: dayAgo } },
    select: { id: true },
  });
  if (duplicate) {
    res.status(409).json({ error: "You already posted this recently." });
    return;
  }
  if ((await prisma.communityPost.count({ where: { user_id: me, created_at: { gte: hourAgo() } } })) >= LIMITS.postsPerHour) {
    res.status(429).json({ error: `You can publish up to ${LIMITS.postsPerHour} posts an hour. Please try again later.` });
    return;
  }

  const screen = screenContent(`${title}\n${body}`, await universityHosts());
  if (screen.decision === "block") {
    res.status(422).json({ error: screen.message, flags: screen.flags });
    return;
  }
  const held = screen.decision === "review";
  const post = await prisma.communityPost.create({
    data: {
      user_id: me,
      title,
      body,
      category,
      country,
      university_id,
      status: held ? "pending_review" : "approved",
      risk_flags: screen.flags.length ? screen.flags : undefined,
    },
  });
  res.status(201).json({ id: post.id, held, message: held ? screen.message : "Your post is live." });
});

communityRouter.post("/community/posts/:id/replies", requireAuth, async (req: Request, res: Response) => {
  const id = parseId(String(req.params.id));
  const post = id ? await prisma.communityPost.findUnique({ where: { id }, select: { id: true, status: true } }) : null;
  if (!post || post.status !== "approved") {
    res.status(404).json({ error: "Post not found." });
    return;
  }
  const parsed = replySchema.safeParse(req.body ?? {});
  if (!parsed.success) return invalid(res, parsed.error);
  const me = req.session.userId!;
  if ((await prisma.communityReply.count({ where: { user_id: me, created_at: { gte: hourAgo() } } })) >= LIMITS.repliesPerHour) {
    res.status(429).json({ error: "You're replying too quickly. Please try again later." });
    return;
  }
  const screen = screenContent(parsed.data.body, await universityHosts());
  if (screen.decision === "block") {
    res.status(422).json({ error: screen.message, flags: screen.flags });
    return;
  }
  const held = screen.decision === "review";
  const reply = await prisma.communityReply.create({
    data: {
      post_id: post.id,
      user_id: me,
      body: parsed.data.body,
      status: held ? "pending_review" : "approved",
      risk_flags: screen.flags.length ? screen.flags : undefined,
    },
  });
  res.status(201).json({ id: reply.id, held, message: held ? screen.message : "Reply posted." });
});

communityRouter.post("/community/posts/:id/helpful", requireAuth, async (req: Request, res: Response) => {
  const id = parseId(String(req.params.id));
  const post = id ? await prisma.communityPost.findUnique({ where: { id }, select: { id: true, status: true, user_id: true } }) : null;
  if (!post || post.status !== "approved") {
    res.status(404).json({ error: "Post not found." });
    return;
  }
  const me = req.session.userId!;
  if (post.user_id === me) {
    res.status(400).json({ error: "You can't mark your own post as helpful." });
    return;
  }
  const key = { post_id_user_id: { post_id: post.id, user_id: me } };
  const existing = await prisma.postHelpful.findUnique({ where: key });
  if (existing) await prisma.postHelpful.delete({ where: key });
  else await prisma.postHelpful.create({ data: { post_id: post.id, user_id: me } });
  // Recount rather than +1/-1, so the number can never drift.
  const count = await prisma.postHelpful.count({ where: { post_id: post.id } });
  await prisma.communityPost.update({ where: { id: post.id }, data: { helpful_count: count } });
  res.json({ helpful: !existing, helpful_count: count });
});

communityRouter.post("/community/reports", requireAuth, async (req: Request, res: Response) => {
  const parsed = reportSchema.safeParse(req.body ?? {});
  if (!parsed.success) return invalid(res, parsed.error);
  const { target_type, target_id, reason, details } = parsed.data;
  const me = req.session.userId!;

  const target =
    target_type === "post"
      ? await prisma.communityPost.findUnique({ where: { id: target_id }, select: { id: true, status: true, user_id: true } })
      : await prisma.communityReply.findUnique({
          where: { id: target_id },
          select: { id: true, status: true, user_id: true, post: { select: { status: true } } },
        });
  const visible =
    target && target.status === "approved" && (target_type === "post" || (target as { post?: { status: string } }).post?.status === "approved");
  if (!target || !visible) {
    res.status(404).json({ error: "Content not found." });
    return;
  }
  if (target.user_id === me) {
    res.status(400).json({ error: "You can't report your own content." });
    return;
  }
  const already = await prisma.communityReport.findUnique({
    where: { reporter_id_target_type_target_id: { reporter_id: me, target_type, target_id } },
  });
  if (already) {
    res.status(409).json({ error: "You've already reported this." });
    return;
  }
  await prisma.communityReport.create({ data: { reporter_id: me, target_type, target_id, reason, details } });

  const open = await prisma.communityReport.count({ where: { target_type, target_id, status: "open" } });
  let autoHidden = false;
  if (open >= LIMITS.reportsToAutoHide) {
    const data = {
      status: "flagged",
      moderation_note: `Automatically hidden after ${open} reports; waiting for a moderator.`,
    };
    if (target_type === "post") await prisma.communityPost.update({ where: { id: target_id }, data });
    else await prisma.communityReply.update({ where: { id: target_id }, data });
    autoHidden = true;
  }
  res.status(201).json({ reported: true, auto_hidden: autoHidden });
});

// ------------------------------------------------------------------ moderation

communityRouter.get("/community/moderation", requireAuth, requireModerator, async (req: Request, res: Response) => {
  const held = { status: { in: ["pending_review", "flagged"] } };
  const me = viewer(req);
  const [posts, replies, reports] = await Promise.all([
    prisma.communityPost.findMany({ where: held, orderBy: { created_at: "asc" }, include: { author: authorSelect } }),
    prisma.communityReply.findMany({
      where: held,
      orderBy: { created_at: "asc" },
      include: { author: authorSelect, post: { select: { id: true, title: true } } },
    }),
    prisma.communityReport.findMany({ where: { status: "open" }, orderBy: { created_at: "asc" } }),
  ]);
  const opts = { viewerId: me, isModerator: true };
  res.json({
    posts: posts.map((p: (typeof posts)[number]) => serializeAuthored(p, opts)),
    replies: replies.map((r: (typeof replies)[number]) => serializeAuthored(r, opts)),
    reports,
  });
});

communityRouter.post("/community/moderation/:kind/:id", requireAuth, requireModerator, async (req: Request, res: Response) => {
  const kind = String(req.params.kind);
  const id = parseId(String(req.params.id));
  const parsed = moderateSchema.safeParse(req.body ?? {});
  if (!parsed.success) return invalid(res, parsed.error);
  if ((kind !== "post" && kind !== "reply") || !id) {
    res.status(404).json({ error: "Content not found." });
    return;
  }
  const data = {
    status: parsed.data.action === "approve" ? "approved" : "removed",
    reviewed_by_id: req.session.userId!,
    reviewed_at: new Date(),
    ...(parsed.data.note ? { moderation_note: parsed.data.note } : {}),
  };
  const exists =
    kind === "post"
      ? await prisma.communityPost.findUnique({ where: { id }, select: { id: true } })
      : await prisma.communityReply.findUnique({ where: { id }, select: { id: true } });
  if (!exists) {
    res.status(404).json({ error: "Content not found." });
    return;
  }
  if (kind === "post") await prisma.communityPost.update({ where: { id }, data });
  else await prisma.communityReply.update({ where: { id }, data });
  await prisma.communityReport.updateMany({
    where: { target_type: kind, target_id: id, status: "open" },
    data: { status: parsed.data.action === "approve" ? "dismissed" : "resolved", resolved_at: new Date() },
  });
  await audit(req, {
    action: kind === "post" ? "community.post_moderated" : "community.reply_moderated",
    actorId: req.session.userId!,
    targetType: kind,
    targetId: id,
    details: { decision: data.status, note: parsed.data.note ?? null },
  });
  res.json({ id, kind, status: data.status });
});
