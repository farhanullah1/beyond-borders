import { Router, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { prisma } from "../db/prisma.js";
import { env } from "../config/env.js";
import { requireAuth } from "../middleware/auth.js";
import { callAiService } from "../services/aiClient.js";
import { aiHealth } from "../services/aiProcess.js";
import { profileFacts } from "../services/documents.js";
import { matchesForAssistant } from "../services/matches.js";

// Module 9: AI study-abroad assistant. Express handles login, limits, the profile and the
// student's scholarship matches; the Python service finds records, calls the AI model and,
// with Claude, checks the web for anything the records don't cover.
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
  web_sources?: { title: string; url: string }[];
  used_web?: boolean;
}

export const SUGGESTED_QUESTIONS = [
  "Which scholarships match my profile?",
  "How much money do I need for the German blocked account?",
  "Which fully funded scholarships can Pakistani students get?",
  "How much bank balance do I need for a UK student visa?",
  "Can I work part-time while studying in Canada?",
  "When does the Türkiye Scholarships application open?",
  "Which countries let me work for 2 years after graduating?",
];

assistantRouter.get("/assistant/info", async (_req: Request, res: Response) => {
  const health = await aiHealth();
  // "ai": an AI model writes answers. "records": answers come straight from our records.
  // "starting": the assistant process hasn't answered its health check yet (or has stopped).
  const mode = !env.aiServiceUrl ? "off" : !health.running ? "starting" : health.ai_enabled ? "ai" : "records";
  res.json({
    available: Boolean(env.aiServiceUrl),
    mode,
    provider: mode === "ai" ? health.provider : null,
    // Which model answers, and whether the AI service has accepted the key (null: not checked yet).
    model: mode === "ai" ? health.model : null,
    key_ok: mode === "ai" ? health.key_ok : null,
    web: mode === "ai" && health.web_search,
    suggestions: SUGGESTED_QUESTIONS,
  });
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
  // The student's own open scholarship matches, so answers start from what they can apply to.
  const matches = await matchesForAssistant(req.session.userId!).catch(() => []);

  const reply = await callAiService<AssistantReply>(
    "/chat",
    {
      message: parsed.data.message,
      history: parsed.data.history,
      profile_facts: facts,
      matches,
      today: new Date().toISOString().slice(0, 10),
    },
    // Answers that check the web take longer.
    90_000
  );
  if (!reply) {
    res.status(503).json({ error: "The assistant is having trouble right now. Please try again in a minute." });
    return;
  }
  res.json(reply);
});
