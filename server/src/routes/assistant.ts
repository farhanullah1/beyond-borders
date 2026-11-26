import { Router, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { prisma } from "../db/prisma.js";
import { env } from "../config/env.js";
import { requireAuth } from "../middleware/auth.js";
import { callAiService } from "../services/aiClient.js";
import { profileFacts } from "../services/documents.js";

// Module 9: AI study-abroad assistant. Express handles login, limits and the profile;
// the Python service does retrieval and calls Grok.
export const assistantRouter = Router();

// AI calls cost money: 30 questions an hour per student.
const perStudentLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `user:${req.session.userId}`,
  message: { error: "You've asked a lot of questions this hour. Please try again a little later." },
});

const chatSchema = z
  .object({
    message: z.string().trim().min(2, "Please type a question.").max(1000, "Please keep questions under 1,000 characters."),
    history: z
      .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) }).strict())
      .max(20)
      .default([]),
  })
  .strict();

export interface AssistantReply {
  answer: string;
  sources: { title: string; link: string; source_url: string | null; verified: boolean }[];
  used_ai: boolean;
}

export const SUGGESTED_QUESTIONS = [
  "How much money do I need for the German blocked account?",
  "Which scholarships can Pakistani students apply for in Hungary?",
  "Can I work part-time while studying in Italy?",
  "What documents do I need for a US student visa?",
  "How long does the APS certificate take?",
];

assistantRouter.get("/assistant/info", (_req: Request, res: Response) => {
  res.json({ available: Boolean(env.aiServiceUrl), suggestions: SUGGESTED_QUESTIONS });
});

assistantRouter.post("/assistant/chat", requireAuth, perStudentLimit, async (req: Request, res: Response) => {
  const parsed = chatSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.errors[0]?.message ?? "Please check your question." });
    return;
  }
  if (!env.aiServiceUrl) {
    res.status(503).json({ error: "The assistant isn't switched on yet. Browse Countries, Scholarships and Visa in the meantime." });
    return;
  }

  // Profile facts come from the database for the logged-in student only.
  const user = await prisma.user.findUnique({
    where: { id: req.session.userId! },
    select: {
      full_name: true,
      profile: {
        select: {
          current_degree: true,
          previous_qualification: true,
          field_of_study: true,
          score_type: true,
          score_scale: true,
          score_value: true,
          english_test: true,
          english_score: true,
          preferred_destination: true,
        },
      },
    },
  });
  // The name isn't needed to answer questions, so it isn't sent to the AI service.
  const facts = user?.profile ? profileFacts({ full_name: "", ...user.profile }).filter((f) => !f.startsWith("Name:")) : [];

  const reply = await callAiService<AssistantReply>("/chat", {
    message: parsed.data.message,
    history: parsed.data.history,
    profile_facts: facts,
  });
  if (!reply) {
    res.status(503).json({ error: "The assistant is having trouble right now. Please try again in a minute." });
    return;
  }
  res.json(reply);
});
