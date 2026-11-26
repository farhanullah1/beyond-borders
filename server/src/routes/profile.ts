import { Router, type Request, type Response } from "express";
import { prisma } from "../db/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { profileUpdateSchema } from "../validation/auth.js";
import { calculateProfileCompletion } from "../utils/profileCompletion.js";

export const profileRouter = Router();

profileRouter.get("/profile", requireAuth, async (req: Request, res: Response) => {
  const userId = req.session.userId!;
  let profile = await prisma.studentProfile.findUnique({ where: { user_id: userId } });

  if (!profile) {
    profile = await prisma.studentProfile.create({ data: { user_id: userId } });
  }

  res.json({
    profile,
    completion_percent: calculateProfileCompletion(profile),
  });
});

profileRouter.put("/profile", requireAuth, async (req: Request, res: Response) => {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.errors[0]?.message ?? "Please check your details.",
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const userId = req.session.userId!;
  // Keep only fields the client actually sent, so a partial update never resets others.
  const data = Object.fromEntries(
    Object.entries(parsed.data).filter(([, v]) => v !== undefined)
  );

  const profile = await prisma.studentProfile.upsert({
    where: { user_id: userId },
    create: {
      user_id: userId,
      ...data,
    },
    update: {
      ...data,
    },
  });

  res.json({
    profile,
    completion_percent: calculateProfileCompletion(profile),
  });
});
