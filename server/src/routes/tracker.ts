import { Router, type Request, type Response } from "express";
import type { ZodError } from "zod";
import { prisma } from "../db/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import {
  DECISIONS,
  DEFAULT_CHECKLIST,
  DEGREE_LEVELS,
  INTERVIEW_STATUSES,
  STATUSES,
  createSchema,
  serializeApplication,
  startOfToday,
  statusSchema,
  trackerMetrics,
  updateSchema,
  withSubmissionDate,
} from "../services/tracker.js";

// Module 8: Application Tracker. Every route works only on the logged-in student's own
// applications; another student's id simply isn't found.
export const trackerRouter = Router();
trackerRouter.use("/tracker", requireAuth);

const include = { university: { select: { id: true, name: true, country: true } } } as const;

function validationError(res: Response, error: ZodError) {
  res.status(400).json({ error: "Please check the highlighted fields.", details: error.flatten().fieldErrors });
}

function parseId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

async function ownApplication(req: Request) {
  const id = parseId(String(req.params.id));
  if (!id) return null;
  return prisma.studentApplication.findFirst({ where: { id, user_id: req.session.userId! } });
}

async function universityExists(id: number | null | undefined) {
  if (!id) return true;
  return Boolean(await prisma.university.findUnique({ where: { id }, select: { id: true } }));
}

trackerRouter.get("/tracker/options", (_req: Request, res: Response) => {
  res.json({
    statuses: STATUSES,
    degree_levels: DEGREE_LEVELS,
    interview_statuses: INTERVIEW_STATUSES,
    decisions: DECISIONS,
    default_checklist: DEFAULT_CHECKLIST,
  });
});

trackerRouter.get("/tracker", async (req: Request, res: Response) => {
  const apps = await prisma.studentApplication.findMany({
    where: { user_id: req.session.userId! },
    include,
    orderBy: [{ application_deadline: { sort: "asc", nulls: "last" } }, { created_at: "desc" }],
  });
  const today = startOfToday();
  res.json({
    count: apps.length,
    metrics: trackerMetrics(apps, today),
    data: apps.map((a) => serializeApplication(a, today)),
  });
});

trackerRouter.post("/tracker", async (req: Request, res: Response) => {
  const parsed = createSchema.safeParse(req.body ?? {});
  if (!parsed.success) return validationError(res, parsed.error);
  if (!(await universityExists(parsed.data.university_id))) {
    res.status(400).json({ error: "That university wasn't found.", details: { university_id: ["Not found"] } });
    return;
  }
  const data = withSubmissionDate({ checklist: DEFAULT_CHECKLIST, ...parsed.data }, null);
  const created = await prisma.studentApplication.create({
    data: { ...data, user_id: req.session.userId! } as never,
    include,
  });
  res.status(201).json({ data: serializeApplication(created) });
});

trackerRouter.patch("/tracker/:id", async (req: Request, res: Response) => {
  const existing = await ownApplication(req);
  if (!existing) {
    res.status(404).json({ error: "Application not found." });
    return;
  }
  const parsed = updateSchema.safeParse(req.body ?? {});
  if (!parsed.success) return validationError(res, parsed.error);
  if (!(await universityExists(parsed.data.university_id))) {
    res.status(400).json({ error: "That university wasn't found.", details: { university_id: ["Not found"] } });
    return;
  }
  // The application must still name a university after the change.
  const uniId = "university_id" in parsed.data ? parsed.data.university_id : existing.university_id;
  const custom = "custom_university_name" in parsed.data ? parsed.data.custom_university_name : existing.custom_university_name;
  if (!uniId && !custom) {
    res.status(400).json({ error: "Choose a university from the list or type its name." });
    return;
  }
  const data = withSubmissionDate(parsed.data, existing.submission_date);
  const updated = await prisma.studentApplication.update({ where: { id: existing.id }, data: data as never, include });
  res.json({ data: serializeApplication(updated) });
});

// Quick status change, used by the board's drag-and-drop and status menu.
trackerRouter.patch("/tracker/:id/status", async (req: Request, res: Response) => {
  const existing = await ownApplication(req);
  if (!existing) {
    res.status(404).json({ error: "Application not found." });
    return;
  }
  const parsed = statusSchema.safeParse(req.body ?? {});
  if (!parsed.success) return validationError(res, parsed.error);
  const data = withSubmissionDate(parsed.data, existing.submission_date);
  const updated = await prisma.studentApplication.update({ where: { id: existing.id }, data, include });
  res.json({ data: serializeApplication(updated) });
});

trackerRouter.delete("/tracker/:id", async (req: Request, res: Response) => {
  const existing = await ownApplication(req);
  if (!existing) {
    res.status(404).json({ error: "Application not found." });
    return;
  }
  await prisma.studentApplication.delete({ where: { id: existing.id } });
  res.json({ deleted: true });
});
