import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { prisma } from "../db/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { calculateFunds, groupByStage, parseMonths, splitProviders, verificationFields } from "../services/visa.js";

// Module 10: visa and pre-departure guides. Reading is public; ticking items needs login.
export const visaRouter = Router();

function sessionUserId(req: Request): number | null {
  return typeof req.session?.userId === "number" ? req.session.userId : null;
}

async function findGuide(key: string) {
  const k = key.trim();
  return prisma.visaGuide.findFirst({
    where: {
      OR: [
        { country: { equals: k, mode: "insensitive" } },
        { country_code: { equals: k, mode: "insensitive" } },
      ],
    },
    include: { checklist_items: { orderBy: { display_order: "asc" } } },
  });
}

visaRouter.get("/visa", async (_req: Request, res: Response) => {
  const guides = await prisma.visaGuide.findMany({
    orderBy: { country: "asc" },
    select: {
      country: true,
      country_code: true,
      flag_emoji: true,
      visa_title: true,
      financial_amount_formatted: true,
      processing_time: true,
      verification_status: true,
      last_verified_at: true,
      next_review_date: true,
    },
  });
  res.json({ count: guides.length, data: guides.map((g) => ({ ...g, ...verificationFields(g) })) });
});

visaRouter.get("/visa/:country", async (req: Request, res: Response) => {
  const guide = await findGuide(String(req.params.country));
  if (!guide) {
    res.status(404).json({ error: "Visa guide not found." });
    return;
  }
  const userId = sessionUserId(req);
  const done = userId
    ? new Set<number>(
        (
          await prisma.visaChecklistProgress.findMany({
            where: { user_id: userId, item: { visa_guide_id: guide.id } },
            select: { item_id: true },
          })
        ).map((r: { item_id: number }) => r.item_id)
      )
    : null;

  const { checklist_items, ...rest } = guide;
  const items = checklist_items.map((i: (typeof checklist_items)[number]) => ({ ...i, completed: done ? done.has(i.id) : null }));
  res.json({
    data: {
      ...rest,
      ...verificationFields(guide),
      approved_providers: splitProviders(guide.approved_providers),
      stages: groupByStage(items),
      progress: done ? { completed: done.size, total: items.length } : null,
      funds: calculateFunds(guide, 12),
    },
  });
});

visaRouter.get("/visa/:country/funds", async (req: Request, res: Response) => {
  const guide = await findGuide(String(req.params.country));
  if (!guide) {
    res.status(404).json({ error: "Visa guide not found." });
    return;
  }
  res.json({ country: guide.country, ...calculateFunds(guide, parseMonths(req.query.months)) });
});

const tickBody = z.object({ completed: z.boolean() }).strict();

visaRouter.post("/visa/items/:itemId/progress", requireAuth, async (req: Request, res: Response) => {
  const parsed = tickBody.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "Send { completed: true } or { completed: false }." });
    return;
  }
  const itemId = Number(req.params.itemId);
  const item = Number.isInteger(itemId) ? await prisma.visaChecklistItem.findUnique({ where: { id: itemId } }) : null;
  if (!item) {
    res.status(404).json({ error: "Checklist item not found." });
    return;
  }
  const userId = req.session.userId!;
  if (parsed.data.completed) {
    await prisma.visaChecklistProgress.upsert({
      where: { user_id_item_id: { user_id: userId, item_id: itemId } },
      create: { user_id: userId, item_id: itemId },
      update: {},
    });
  } else {
    await prisma.visaChecklistProgress.deleteMany({ where: { user_id: userId, item_id: itemId } });
  }
  const [completed, total] = await Promise.all([
    prisma.visaChecklistProgress.count({ where: { user_id: userId, item: { visa_guide_id: item.visa_guide_id } } }),
    prisma.visaChecklistItem.count({ where: { visa_guide_id: item.visa_guide_id } }),
  ]);
  res.json({ item_id: itemId, completed: parsed.data.completed, progress: { completed, total } });
});
