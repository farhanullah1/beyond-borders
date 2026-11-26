import { Router, type Request, type Response } from "express";
import { prisma } from "../db/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { DOCUMENT_GUIDES, findGuide } from "../data/documentGuides.js";
import { callAiService } from "../services/aiClient.js";
import {
  DRAFT_DISCLAIMER,
  STATUSES,
  buildOutline,
  cleanChecklist,
  draftSchema,
  profileFacts,
  statusSchema,
  type DraftProfile,
} from "../services/documents.js";

// Module 7: Document Assistant. Guidance is public; progress and drafts are personal.
export const documentsRouter = Router();

const DRAFTS_PER_HOUR = 20;

const emptyProfile = {
  current_degree: null,
  previous_qualification: null,
  field_of_study: null,
  score_type: null,
  score_scale: null,
  score_value: null,
  english_test: null,
  english_score: null,
  preferred_destination: null,
};


function viewer(req: Request) {
  return typeof req.session?.userId === "number" ? req.session.userId : null;
}

documentsRouter.get("/documents", async (req: Request, res: Response) => {
  const me = viewer(req);
  const rows = me ? await prisma.studentDocument.findMany({ where: { user_id: me } }) : [];
  const byType = new Map(rows.map((r: (typeof rows)[number]) => [r.doc_type, r]));
  res.json({
    statuses: STATUSES,
    data: DOCUMENT_GUIDES.map((g) => {
      const r = byType.get(g.doc_type) as { status: string; checklist_done: unknown; notes: string | null } | undefined;
      return {
        ...g,
        progress: me
          ? {
              status: r?.status ?? "Not started",
              checklist_done: Array.isArray(r?.checklist_done) ? (r!.checklist_done as number[]) : [],
              notes: r?.notes ?? "",
            }
          : null,
      };
    }),
  });
});

documentsRouter.put("/documents/:docType", requireAuth, async (req: Request, res: Response) => {
  const guide = findGuide(String(req.params.docType));
  if (!guide) {
    res.status(404).json({ error: "Unknown document." });
    return;
  }
  const parsed = statusSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "Please check your input.", details: parsed.error.flatten().fieldErrors });
    return;
  }
  const data = {
    ...(parsed.data.status ? { status: parsed.data.status } : {}),
    ...(parsed.data.checklist_done ? { checklist_done: cleanChecklist(parsed.data.checklist_done, guide) } : {}),
    ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
  };
  const me = req.session.userId!;
  const row = await prisma.studentDocument.upsert({
    where: { user_id_doc_type: { user_id: me, doc_type: guide.doc_type } },
    create: { user_id: me, doc_type: guide.doc_type, ...data },
    update: data,
  });
  res.json({ data: row });
});

documentsRouter.get("/documents/:docType/drafts", requireAuth, async (req: Request, res: Response) => {
  const guide = findGuide(String(req.params.docType));
  if (!guide) {
    res.status(404).json({ error: "Unknown document." });
    return;
  }
  const drafts = await prisma.documentDraft.findMany({
    where: { user_id: req.session.userId!, doc_type: guide.doc_type },
    orderBy: { created_at: "desc" },
    take: 10,
  });
  res.json({ data: drafts });
});

interface AiDraftReply {
  content: string;
}

documentsRouter.post("/documents/drafts", requireAuth, async (req: Request, res: Response) => {
  const parsed = draftSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.errors[0]?.message ?? "Please check your input.", details: parsed.error.flatten().fieldErrors });
    return;
  }
  const me = req.session.userId!;
  const since = new Date(Date.now() - 60 * 60 * 1000);
  if ((await prisma.documentDraft.count({ where: { user_id: me, created_at: { gte: since } } })) >= DRAFTS_PER_HOUR) {
    res.status(429).json({ error: `You can create up to ${DRAFTS_PER_HOUR} drafts an hour. Please try again later.` });
    return;
  }

  const guide = findGuide(parsed.data.doc_type)!;
  const user = await prisma.user.findUnique({
    where: { id: me },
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
  const profile: DraftProfile | null = user ? { ...(user.profile ?? emptyProfile), full_name: user.full_name } : null;
  const facts = profileFacts(profile);

  // Try the AI service; fall back to a plain outline so the feature always works.
  const ai = await callAiService<AiDraftReply>("/documents/draft", {
    doc_type: guide.doc_type,
    doc_title: guide.title,
    action: parsed.data.action,
    structure: guide.structure,
    profile_facts: facts,
    user_input: parsed.data.user_input,
    target_university: parsed.data.target_university,
    target_program: parsed.data.target_program,
  });
  const usedAi = Boolean(ai?.content && ai.content.trim().length > 0);
  const content = usedAi ? ai!.content.trim() : buildOutline(guide, parsed.data, facts);

  const draft = await prisma.documentDraft.create({
    data: {
      user_id: me,
      doc_type: guide.doc_type,
      action: parsed.data.action,
      target_university: parsed.data.target_university || null,
      target_program: parsed.data.target_program || null,
      user_facts: parsed.data.user_input,
      content,
      source: usedAi ? "ai" : "outline",
    },
  });
  res.status(201).json({ data: draft, disclaimer: DRAFT_DISCLAIMER, ai_available: usedAi });
});

