import { Router, type Request, type Response } from "express";
import { aiHealth, aiManagedHere, restartAiAssistant, setAiKeyOverride } from "../services/aiProcess.js";
import {
  aiKeySchema,
  environmentAiKey,
  envVarFor,
  providerList,
  removeAiKey,
  saveAiKey,
  savedAiKeyInfo,
  testAiKey,
} from "../services/aiKeys.js";
import {
  getUpdateSettings,
  isRunning,
  latestUpdateRun,
  nextRunAt,
  runScholarshipUpdates,
  saveUpdateSettings,
  settingsSchema,
} from "../services/scholarshipUpdates.js";
import { startOfToday } from "../services/scholarships.js";
import rateLimit from "express-rate-limit";
import { z, type ZodError } from "zod";
import { prisma } from "../db/prisma.js";
import { requireRole, ROLES, type Role } from "../middleware/auth.js";
import { audit, AUDIT_ACTIONS } from "../services/audit.js";
import {
  CONTENT_TYPES,
  fieldsFor,
  getContentType,
  schemaFor,
  serializeRecord,
  type ContentType,
} from "../admin/contentTypes.js";

// Admin console API. Moderators can see the overview; everything else is admin-only.
// Every change made here is written to the audit log.
export const adminRouter = Router();

const adminLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many admin requests. Please slow down." },
});
adminRouter.use("/admin", adminLimiter);

const PAGE_SIZE = 25;
const db = prisma as unknown as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function parseId(raw: unknown): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 && id < 2_147_483_647 ? id : null;
}

function parsePage(raw: unknown): number {
  const p = Number(raw);
  return Number.isInteger(p) && p > 0 && p < 100_000 ? p : 1;
}

function invalid(res: Response, error: ZodError) {
  res.status(400).json({
    error: error.errors[0]?.message ? `${error.errors[0].path.join(".") || "Request"}: ${error.errors[0].message}` : "Please check the form.",
    details: error.flatten().fieldErrors,
  });
}

function prismaError(res: Response, err: unknown): boolean {
  const code = (err as { code?: string })?.code;
  if (code === "P2002") {
    res.status(409).json({ error: "Another record already uses that value (it must be unique)." });
    return true;
  }
  if (code === "P2003") {
    res.status(409).json({ error: "This record is linked to other records. Remove or move those first." });
    return true;
  }
  if (code === "P2025") {
    res.status(404).json({ error: "Record not found." });
    return true;
  }
  return false;
}

function changedFields(before: Record<string, unknown>, after: Record<string, unknown>) {
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  for (const key of Object.keys(after)) {
    if (JSON.stringify(before[key] ?? null) !== JSON.stringify(after[key] ?? null)) {
      changes[key] = { from: before[key] ?? null, to: after[key] ?? null };
    }
  }
  return changes;
}

// ------------------------------------------------------------------ overview

adminRouter.get("/admin/overview", requireRole("moderator"), async (req: Request, res: Response) => {
  const today = new Date();
  const [users, byRole, suspended, pendingPosts, pendingReplies, openReports, recent] = await Promise.all([
    prisma.user.count(),
    prisma.user.groupBy({ by: ["role"], _count: { _all: true } }),
    prisma.user.count({ where: { is_suspended: true } }),
    prisma.communityPost.count({ where: { status: "pending" } }),
    prisma.communityReply.count({ where: { status: "pending" } }),
    prisma.communityReport.count({ where: { status: "open" } }),
    req.staff!.role === "admin"
      ? prisma.auditLog.findMany({ orderBy: { id: "desc" }, take: 8 })
      : Promise.resolve([]),
  ]);

  const content: Record<string, { label: string; total: number; needs_review: number }> = {};
  for (const type of Object.values(CONTENT_TYPES)) {
    const fields = fieldsFor(type.key).map((f) => f.name);
    const total = await db[type.delegate].count();
    let needsReview = 0;
    if (fields.includes("verification_status")) {
      const or: Record<string, unknown>[] = [{ verification_status: { not: "Verified" } }];
      if (fields.includes("next_review_date")) or.push({ next_review_date: { lt: today } });
      needsReview = await db[type.delegate].count({ where: { OR: or } });
    }
    content[type.key] = { label: type.label, total, needs_review: needsReview };
  }

  res.json({
    viewer: req.staff,
    users: {
      total: users,
      suspended,
      by_role: Object.fromEntries(ROLES.map((r) => [r, byRole.find((b: { role: string }) => b.role === r)?._count._all ?? 0])),
    },
    moderation: { pending_posts: pendingPosts, pending_replies: pendingReplies, open_reports: openReports },
    content,
    assistant: await aiHealth(),
    scholarship_updates: await latestUpdateRun(),
    recent_activity: recent,
  });
});

// ------------------------------------------------------------------ automatic scholarship updates

adminRouter.get("/admin/scholarship-updates", requireRole("admin"), async (_req: Request, res: Response) => {
  const today = startOfToday();
  const [settings, runs, health, autoTotal, waiting, liveNow, closedHidden, next] = await Promise.all([
    getUpdateSettings(),
    prisma.scholarshipUpdateRun.findMany({ orderBy: { started_at: "desc" }, take: 12 }),
    aiHealth(),
    prisma.scholarship.count({ where: { source: "auto" } }),
    prisma.scholarship.findMany({
      where: { is_published: false },
      orderBy: { found_at: "desc" },
      take: 20,
      select: { id: true, name: true, country: true, closing_date: true, official_application_url: true, found_at: true },
    }),
    prisma.scholarship.count({ where: { is_published: true, closing_date: { gte: today } } }),
    prisma.scholarship.count({ where: { is_published: true, closing_date: { lt: today } } }),
    nextRunAt(),
  ]);
  res.json({
    settings,
    running: isRunning(),
    next_run_at: next,
    // Any AI key reads official pages; Claude, Gemini or Grok can also search the web.
    ai: { ready: health.ai_enabled, web: health.web_search, provider: health.provider, model: health.model, last_error: health.last_error },
    counts: { auto_total: autoTotal, waiting_review: waiting.length, live_now: liveNow, closed_hidden: closedHidden },
    waiting,
    runs,
  });
});

adminRouter.put("/admin/scholarship-updates/settings", requireRole("admin"), async (req: Request, res: Response) => {
  const parsed = settingsSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    invalid(res, parsed.error);
    return;
  }
  await saveUpdateSettings(parsed.data);
  await audit(req, {
    action: "content.updated",
    actorId: req.staff!.id,
    actorEmail: req.staff!.email,
    targetType: "settings",
    targetId: "scholarship_updates",
    details: parsed.data,
  });
  res.json({ settings: parsed.data, next_run_at: await nextRunAt() });
});

adminRouter.post("/admin/scholarship-updates/run", requireRole("admin"), async (req: Request, res: Response) => {
  if (isRunning()) {
    res.status(409).json({ error: "A check is already running. It usually takes 1 to 3 minutes." });
    return;
  }
  // The web research takes a few minutes, so it runs in the background; the page polls for the result.
  void runScholarshipUpdates("admin");
  await audit(req, {
    action: "content.updated",
    actorId: req.staff!.id,
    actorEmail: req.staff!.email,
    targetType: "settings",
    targetId: "scholarship_updates.run",
  });
  res.status(202).json({ started: true });
});

adminRouter.post("/admin/scholarship-updates/:id/publish", requireRole("admin"), async (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  const row = id ? await prisma.scholarship.findUnique({ where: { id }, select: { id: true, name: true } }) : null;
  if (!row) {
    res.status(404).json({ error: "Scholarship not found." });
    return;
  }
  await prisma.scholarship.update({ where: { id: row.id }, data: { is_published: true } });
  await audit(req, {
    action: "content.updated",
    actorId: req.staff!.id,
    actorEmail: req.staff!.email,
    targetType: "scholarships",
    targetId: row.id,
    details: { is_published: true },
  });
  res.json({ id: row.id, published: true });
});

// ------------------------------------------------------------------ AI assistant key

// Saving a key calls the AI service to check it, so key changes are limited per admin.
const keyLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `staff:${req.staff?.id ?? "unknown"}`,
  message: { error: "Too many key changes. Please try again in a few minutes." },
});

adminRouter.get("/admin/assistant", requireRole("admin"), async (_req: Request, res: Response) => {
  const [health, saved] = await Promise.all([aiHealth(), savedAiKeyInfo()]);
  res.json({ health, saved, environment: environmentAiKey(), managed: aiManagedHere(), providers: providerList() });
});

adminRouter.put("/admin/assistant/key", requireRole("admin"), keyLimiter, async (req: Request, res: Response) => {
  const parsed = aiKeySchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.errors[0]?.message ?? "Please check the key." });
    return;
  }
  const { provider, api_key } = parsed.data;
  const test = await testAiKey(provider, api_key);
  if (!test.ok) {
    res.status(400).json({ error: test.message, test });
    return;
  }
  const saved = await saveAiKey(provider, api_key, req.staff!.email);
  setAiKeyOverride({ provider, envVar: envVarFor(provider), key: api_key });
  const restarted = restartAiAssistant();
  await audit(req, {
    action: "content.updated",
    actorId: req.staff!.id,
    actorEmail: req.staff!.email,
    targetType: "settings",
    targetId: "ai_key",
    details: { provider, ending: saved.last4, check: test.result },
  });
  res.json({ saved, test, restarted });
});

adminRouter.delete("/admin/assistant/key", requireRole("admin"), keyLimiter, async (req: Request, res: Response) => {
  await removeAiKey();
  setAiKeyOverride(null);
  const restarted = restartAiAssistant();
  await audit(req, {
    action: "content.updated",
    actorId: req.staff!.id,
    actorEmail: req.staff!.email,
    targetType: "settings",
    targetId: "ai_key",
    details: { removed: true },
  });
  res.json({ removed: true, restarted, environment: environmentAiKey() });
});

// ------------------------------------------------------------------ users

const userSelect = {
  id: true,
  full_name: true,
  email: true,
  role: true,
  is_suspended: true,
  suspended_reason: true,
  last_login_at: true,
  created_at: true,
} as const;

adminRouter.get("/admin/users", requireRole("admin"), async (req: Request, res: Response) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
  const role = ROLES.includes(req.query.role as Role) ? (req.query.role as Role) : undefined;
  const status = req.query.status === "suspended" ? true : req.query.status === "active" ? false : undefined;
  const page = parsePage(req.query.page);
  const where = {
    ...(q ? { OR: [{ email: { contains: q, mode: "insensitive" as const } }, { full_name: { contains: q, mode: "insensitive" as const } }] } : {}),
    ...(role ? { role } : {}),
    ...(status !== undefined ? { is_suspended: status } : {}),
  };
  const [total, items] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({ where, select: userSelect, orderBy: { id: "asc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
  ]);
  res.json({ items, total, page, page_size: PAGE_SIZE });
});

const roleSchema = z.object({ role: z.enum(["student", "moderator", "admin"]) }).strict();
const suspendSchema = z.object({ reason: z.string().trim().min(3, "Give a short reason.").max(255) }).strict();

async function loadTarget(req: Request, res: Response) {
  const id = parseId(req.params.id);
  const target = id ? await prisma.user.findUnique({ where: { id }, select: userSelect }) : null;
  if (!target) {
    res.status(404).json({ error: "User not found." });
    return null;
  }
  if (target.id === req.staff!.id) {
    res.status(400).json({ error: "You cannot change your own account here. Ask another admin." });
    return null;
  }
  return target;
}

async function activeAdminCount() {
  return prisma.user.count({ where: { role: "admin", is_suspended: false } });
}

// Ends every session the user has, so a suspension or demotion applies immediately.
async function endSessions(userId: number) {
  try {
    await prisma.$executeRaw`DELETE FROM "session" WHERE (sess->>'userId')::int = ${userId}`;
  } catch (err) {
    console.error("[admin] could not end sessions for user", userId, err);
  }
}

adminRouter.patch("/admin/users/:id/role", requireRole("admin"), async (req: Request, res: Response) => {
  const parsed = roleSchema.safeParse(req.body ?? {});
  if (!parsed.success) return invalid(res, parsed.error);
  const target = await loadTarget(req, res);
  if (!target) return;
  if (target.role === parsed.data.role) {
    res.json({ user: target });
    return;
  }
  if (target.role === "admin" && !target.is_suspended && (await activeAdminCount()) <= 1) {
    res.status(400).json({ error: "There must always be at least one admin." });
    return;
  }
  const user = await prisma.user.update({ where: { id: target.id }, data: { role: parsed.data.role }, select: userSelect });
  await audit(req, {
    action: "admin.role_changed",
    actorId: req.staff!.id,
    actorEmail: req.staff!.email,
    targetType: "user",
    targetId: target.id,
    details: { email: target.email, from: target.role, to: parsed.data.role },
  });
  res.json({ user });
});

adminRouter.post("/admin/users/:id/suspend", requireRole("admin"), async (req: Request, res: Response) => {
  const parsed = suspendSchema.safeParse(req.body ?? {});
  if (!parsed.success) return invalid(res, parsed.error);
  const target = await loadTarget(req, res);
  if (!target) return;
  if (target.role === "admin" && !target.is_suspended && (await activeAdminCount()) <= 1) {
    res.status(400).json({ error: "You cannot suspend the last admin." });
    return;
  }
  const user = await prisma.user.update({
    where: { id: target.id },
    data: { is_suspended: true, suspended_reason: parsed.data.reason },
    select: userSelect,
  });
  await endSessions(target.id);
  await audit(req, {
    action: "admin.user_suspended",
    actorId: req.staff!.id,
    actorEmail: req.staff!.email,
    targetType: "user",
    targetId: target.id,
    details: { email: target.email, reason: parsed.data.reason },
  });
  res.json({ user });
});

adminRouter.post("/admin/users/:id/restore", requireRole("admin"), async (req: Request, res: Response) => {
  const target = await loadTarget(req, res);
  if (!target) return;
  const user = await prisma.user.update({
    where: { id: target.id },
    data: { is_suspended: false, suspended_reason: null },
    select: userSelect,
  });
  await audit(req, {
    action: "admin.user_restored",
    actorId: req.staff!.id,
    actorEmail: req.staff!.email,
    targetType: "user",
    targetId: target.id,
    details: { email: target.email },
  });
  res.json({ user });
});

// ------------------------------------------------------------------ audit log

adminRouter.get("/admin/audit", requireRole("admin"), async (req: Request, res: Response) => {
  const action = AUDIT_ACTIONS.includes(req.query.action as (typeof AUDIT_ACTIONS)[number]) ? String(req.query.action) : undefined;
  const prefix = typeof req.query.group === "string" && /^[a-z]+$/.test(req.query.group) ? req.query.group : undefined;
  const actor = typeof req.query.actor === "string" ? req.query.actor.trim().slice(0, 255) : "";
  const page = parsePage(req.query.page);
  const where = {
    ...(action ? { action } : prefix ? { action: { startsWith: `${prefix}.` } } : {}),
    ...(actor ? { actor_email: { contains: actor, mode: "insensitive" as const } } : {}),
  };
  const [total, items] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({ where, orderBy: { id: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
  ]);
  res.json({ items, total, page, page_size: PAGE_SIZE, actions: AUDIT_ACTIONS });
});

// ------------------------------------------------------------------ content (every public table)

function typeOr404(req: Request, res: Response): ContentType | null {
  const type = getContentType(String(req.params.type));
  if (!type) res.status(404).json({ error: "Unknown content type." });
  return type;
}

adminRouter.get("/admin/content", requireRole("admin"), async (_req: Request, res: Response) => {
  const types = await Promise.all(
    Object.values(CONTENT_TYPES).map(async (t) => ({
      key: t.key,
      label: t.label,
      singular: t.singular,
      group: t.group,
      description: t.description,
      title_field: t.titleField,
      subtitle_field: t.subtitleField ?? null,
      parent: t.parent ?? null,
      fields: fieldsFor(t.key),
      count: await db[t.delegate].count(),
    }))
  );
  res.json({ types });
});

adminRouter.get("/admin/content/:type", requireRole("admin"), async (req: Request, res: Response) => {
  const type = typeOr404(req, res);
  if (!type) return;
  const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
  const page = parsePage(req.query.page);
  const parentId = type.parent ? parseId(req.query.parent) : null;
  const fields = fieldsFor(type.key).map((f) => f.name);
  const and: Record<string, unknown>[] = [];
  if (q) and.push({ OR: type.searchFields.map((f) => ({ [f]: { contains: q, mode: "insensitive" } })) });
  if (parentId && type.parent) and.push({ [type.parent.field]: parentId });
  if (req.query.review === "1" && fields.includes("verification_status")) {
    and.push({
      OR: [
        { verification_status: { not: "Verified" } },
        ...(fields.includes("next_review_date") ? [{ next_review_date: { lt: new Date() } }] : []),
      ],
    });
  }
  const where = and.length ? { AND: and } : {};
  const [total, rows] = await Promise.all([
    db[type.delegate].count({ where }),
    db[type.delegate].findMany({ where, orderBy: type.orderBy, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
  ]);
  res.json({
    items: rows.map((r: Record<string, unknown>) => serializeRecord(type.key, r)),
    total,
    page,
    page_size: PAGE_SIZE,
  });
});

// Small id/label lists for the "linked record" dropdowns.
adminRouter.get("/admin/content/:type/options", requireRole("admin"), async (req: Request, res: Response) => {
  const type = typeOr404(req, res);
  if (!type) return;
  const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
  const rows = await db[type.delegate].findMany({
    where: q ? { [type.titleField]: { contains: q, mode: "insensitive" } } : {},
    orderBy: type.orderBy,
    take: 500,
  });
  res.json({
    options: rows.map((r: Record<string, unknown>) => ({
      id: r.id,
      label: String(r[type.titleField] ?? `#${r.id}`) + (type.subtitleField && r[type.subtitleField] ? ` · ${String(r[type.subtitleField]).slice(0, 60)}` : ""),
    })),
  });
});

adminRouter.get("/admin/content/:type/:id", requireRole("admin"), async (req: Request, res: Response) => {
  const type = typeOr404(req, res);
  if (!type) return;
  const id = parseId(req.params.id);
  const row = id ? await db[type.delegate].findUnique({ where: { id } }) : null;
  if (!row) {
    res.status(404).json({ error: "Record not found." });
    return;
  }
  res.json({ item: serializeRecord(type.key, row) });
});

adminRouter.post("/admin/content/:type", requireRole("admin"), async (req: Request, res: Response) => {
  const type = typeOr404(req, res);
  if (!type) return;
  const parsed = schemaFor(type.key, "create").safeParse(req.body ?? {});
  if (!parsed.success) return invalid(res, parsed.error);
  try {
    const row = await db[type.delegate].create({ data: parsed.data });
    const item = serializeRecord(type.key, row);
    await audit(req, {
      action: "content.created",
      actorId: req.staff!.id,
      actorEmail: req.staff!.email,
      targetType: type.key,
      targetId: row.id,
      details: { title: item[type.titleField] ?? null },
    });
    res.status(201).json({ item });
  } catch (err) {
    if (!prismaError(res, err)) throw err;
  }
});

adminRouter.patch("/admin/content/:type/:id", requireRole("admin"), async (req: Request, res: Response) => {
  const type = typeOr404(req, res);
  if (!type) return;
  const id = parseId(req.params.id);
  const parsed = schemaFor(type.key, "update").safeParse(req.body ?? {});
  if (!parsed.success) return invalid(res, parsed.error);
  const before = id ? await db[type.delegate].findUnique({ where: { id } }) : null;
  if (!before) {
    res.status(404).json({ error: "Record not found." });
    return;
  }
  try {
    const row = await db[type.delegate].update({ where: { id }, data: parsed.data });
    const item = serializeRecord(type.key, row);
    const changes = changedFields(serializeRecord(type.key, before), item);
    if (Object.keys(changes).length > 0) {
      await audit(req, {
        action: "content.updated",
        actorId: req.staff!.id,
        actorEmail: req.staff!.email,
        targetType: type.key,
        targetId: id,
        details: { title: item[type.titleField] ?? null, changes },
      });
    }
    res.json({ item });
  } catch (err) {
    if (!prismaError(res, err)) throw err;
  }
});

// One click: mark a record as checked against its official source today.
adminRouter.post("/admin/content/:type/:id/verify", requireRole("admin"), async (req: Request, res: Response) => {
  const type = typeOr404(req, res);
  if (!type) return;
  const fields = fieldsFor(type.key).map((f) => f.name);
  if (!fields.includes("verification_status")) {
    res.status(400).json({ error: "This kind of record has no verification status." });
    return;
  }
  const id = parseId(req.params.id);
  const exists = id ? await db[type.delegate].findUnique({ where: { id } }) : null;
  if (!exists) {
    res.status(404).json({ error: "Record not found." });
    return;
  }
  const today = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
  const review = new Date(today);
  review.setUTCMonth(review.getUTCMonth() + 6);
  const data: Record<string, unknown> = { verification_status: "Verified" };
  if (fields.includes("last_verified_at")) data.last_verified_at = today;
  if (fields.includes("next_review_date")) data.next_review_date = review;
  const row = await db[type.delegate].update({ where: { id }, data });
  const item = serializeRecord(type.key, row);
  await audit(req, {
    action: "content.verified",
    actorId: req.staff!.id,
    actorEmail: req.staff!.email,
    targetType: type.key,
    targetId: id,
    details: { title: item[type.titleField] ?? null, next_review_date: item.next_review_date ?? null },
  });
  res.json({ item });
});

adminRouter.delete("/admin/content/:type/:id", requireRole("admin"), async (req: Request, res: Response) => {
  const type = typeOr404(req, res);
  if (!type) return;
  const id = parseId(req.params.id);
  const before = id ? await db[type.delegate].findUnique({ where: { id } }) : null;
  if (!before) {
    res.status(404).json({ error: "Record not found." });
    return;
  }
  try {
    await db[type.delegate].delete({ where: { id } });
  } catch (err) {
    if (!prismaError(res, err)) throw err;
    return;
  }
  // The full record goes into the log, so a mistaken delete can be put back by hand.
  await audit(req, {
    action: "content.deleted",
    actorId: req.staff!.id,
    actorEmail: req.staff!.email,
    targetType: type.key,
    targetId: id,
    details: { title: before[type.titleField] ?? null, record: serializeRecord(type.key, before) },
  });
  res.json({ deleted: true, id });
});
