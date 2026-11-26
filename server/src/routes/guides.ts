import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { prisma } from "../db/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import {
  buildGuideWhere,
  parseGuideFilters,
  progressSummary,
  stepActionPath,
  verificationFields,
} from "../services/guides.js";

// Module 6: step-by-step application guides. Reading is public; ticking steps off needs login.
export const guidesRouter = Router();

const countrySelect = { select: { name: true, slug: true, flag_emoji: true } } as const;

function sessionUserId(req: Request): number | null {
  return typeof req.session?.userId === "number" ? req.session.userId : null;
}

async function completedStepIds(userId: number, guideId: number): Promise<Set<number>> {
  const rows = await prisma.guideProgress.findMany({
    where: { user_id: userId, step: { guide_id: guideId } },
    select: { step_id: true },
  });
  return new Set<number>(rows.map((r: { step_id: number }) => r.step_id));
}

async function findGuide(key: string) {
  const where = /^\d+$/.test(key) ? { id: Number(key) } : { slug: key.toLowerCase() };
  return prisma.applicationGuide.findFirst({
    where: { ...where, is_active: true },
    include: {
      country: countrySelect,
      steps: {
        orderBy: { step_number: "asc" },
        include: { documents: { orderBy: { display_order: "asc" } } },
      },
    },
  });
}

guidesRouter.get("/guides", async (req: Request, res: Response) => {
  const filters = parseGuideFilters(req.query as Record<string, unknown>);
  const guides = await prisma.applicationGuide.findMany({
    where: buildGuideWhere(filters),
    orderBy: [{ display_order: "asc" }, { title: "asc" }],
    include: { country: countrySelect, steps: { select: { id: true, step_number: true } } },
  });

  // Logged-in students see their progress on each guide (one query for all guides).
  const userId = sessionUserId(req);
  const done = userId
    ? new Set<number>(
        (await prisma.guideProgress.findMany({ where: { user_id: userId }, select: { step_id: true } })).map(
          (r: { step_id: number }) => r.step_id
        )
      )
    : null;

  res.json({
    count: guides.length,
    data: guides.map(({ steps, ...g }: (typeof guides)[number]) => ({
      ...g,
      ...verificationFields(g as { last_verified_at: Date | null; next_review_date: Date | null }),
      step_count: steps.length,
      progress: done ? progressSummary(steps, done) : null,
    })),
  });
});

guidesRouter.get("/guides/:key", async (req: Request, res: Response) => {
  const guide = await findGuide(String(req.params.key));
  if (!guide) {
    res.status(404).json({ error: "Guide not found." });
    return;
  }
  const userId = sessionUserId(req);
  const done = userId ? await completedStepIds(userId, guide.id) : null;

  res.json({
    data: {
      ...guide,
      ...verificationFields(guide),
      steps: guide.steps.map((s) => ({
        ...s,
        action_path: stepActionPath(s.linked_path, guide.country),
        completed: done ? done.has(s.id) : null,
      })),
      progress: done ? progressSummary(guide.steps, done) : null,
    },
  });
});

const progressBody = z.object({ completed: z.boolean() }).strict();

guidesRouter.post("/guides/:id/steps/:stepId/progress", requireAuth, async (req: Request, res: Response) => {
  const parsed = progressBody.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "Send { completed: true } or { completed: false }." });
    return;
  }
  const guideId = Number(req.params.id);
  const stepId = Number(req.params.stepId);
  const step =
    Number.isInteger(guideId) && Number.isInteger(stepId)
      ? await prisma.guideStep.findFirst({ where: { id: stepId, guide_id: guideId, guide: { is_active: true } } })
      : null;
  if (!step) {
    res.status(404).json({ error: "Step not found in this guide." });
    return;
  }
  const userId = req.session.userId!;
  if (parsed.data.completed) {
    await prisma.guideProgress.upsert({
      where: { user_id_step_id: { user_id: userId, step_id: stepId } },
      create: { user_id: userId, step_id: stepId },
      update: {},
    });
  } else {
    await prisma.guideProgress.deleteMany({ where: { user_id: userId, step_id: stepId } });
  }

  const steps = await prisma.guideStep.findMany({ where: { guide_id: guideId }, select: { id: true, step_number: true } });
  res.json({
    step_id: stepId,
    completed: parsed.data.completed,
    progress: progressSummary(steps, await completedStepIds(userId, guideId)),
  });
});

guidesRouter.delete("/guides/:id/progress", requireAuth, async (req: Request, res: Response) => {
  const guideId = Number(req.params.id);
  if (!Number.isInteger(guideId)) {
    res.status(404).json({ error: "Guide not found." });
    return;
  }
  await prisma.guideProgress.deleteMany({ where: { user_id: req.session.userId!, step: { guide_id: guideId } } });
  res.json({ reset: true });
});
