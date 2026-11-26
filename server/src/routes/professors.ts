import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { prisma } from "../db/prisma.js";
import { env } from "../config/env.js";
import {
  buildEmailDraft,
  buildProfessorWhere,
  parseProfessorFilters,
  serializeProfessor,
} from "../services/professors.js";

// Module 5: Professor Finder. Browsing is public. Email drafts use the logged-in student's
// profile when there is one; nothing is ever sent from the platform.
export const professorsRouter = Router();

const includeDemo = () => !env.isProduction;

const emptyProfile = {
  current_degree: null,
  previous_qualification: null,
  field_of_study: null,
  score_type: null,
  score_scale: null,
  score_value: null,
};


const listInclude = {
  university: { select: { id: true, name: true, country: true, city: true } },
  research_areas: { select: { id: true, field_name: true, keywords: true } },
} as const;

function parseId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

async function findVisibleProfessor(id: number) {
  return prisma.professor.findFirst({
    where: { id, ...(includeDemo() ? {} : { is_demo: false }) },
    include: {
      ...listInclude,
      publications: { orderBy: [{ year: "desc" }, { title: "asc" }] },
    },
  });
}

professorsRouter.get("/professors", async (req: Request, res: Response) => {
  const filters = parseProfessorFilters(req.query as Record<string, unknown>);
  const items = await prisma.professor.findMany({
    where: buildProfessorWhere(filters, includeDemo()),
    orderBy: [{ name: "asc" }],
    include: listInclude,
  });
  res.json({ count: items.length, data: items.map((p) => serializeProfessor(p)) });
});

professorsRouter.get("/professors/filters", async (_req: Request, res: Response) => {
  const visible = includeDemo() ? {} : { is_demo: false };
  const [areas, universities] = await Promise.all([
    prisma.researchArea.findMany({
      where: { professor: visible },
      distinct: ["field_name"],
      select: { field_name: true },
      orderBy: { field_name: "asc" },
    }),
    prisma.university.findMany({
      where: { professors: { some: visible } },
      select: { id: true, name: true, country: true },
      orderBy: { name: "asc" },
    }),
  ]);
  res.json({
    research_areas: areas.map((a) => a.field_name),
    universities,
    countries: [...new Set(universities.map((u) => u.country))].sort(),
  });
});

professorsRouter.get("/professors/:id", async (req: Request, res: Response) => {
  const id = parseId(String(req.params.id));
  const prof = id ? await findVisibleProfessor(id) : null;
  if (!prof) {
    res.status(404).json({ error: "Professor not found." });
    return;
  }
  res.json({ data: serializeProfessor(prof) });
});

const draftSchema = z
  .object({
    purpose: z.string().max(80).default(""),
    intake: z.string().max(40).default(""),
    paper_title: z.string().max(300).default(""),
    background: z.string().max(1200).default(""),
  })
  .strict();

professorsRouter.post("/professors/:id/email-draft", async (req: Request, res: Response) => {
  const id = parseId(String(req.params.id));
  const prof = id ? await findVisibleProfessor(id) : null;
  if (!prof) {
    res.status(404).json({ error: "Professor not found." });
    return;
  }
  const parsed = draftSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.errors[0]?.message ?? "Please check your details.", details: parsed.error.flatten().fieldErrors });
    return;
  }

  // Student details come only from the logged-in session, never from the request body.
  const userId = typeof req.session?.userId === "number" ? req.session.userId : null;
  const student = userId
    ? await prisma.user.findUnique({
        where: { id: userId },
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
            },
          },
        },
      })
    : null;

  const draft = buildEmailDraft(
    prof,
    student ? { ...(student.profile ?? emptyProfile), full_name: student.full_name } : null,
    parsed.data
  );
  res.json({
    ...draft,
    to: prof.public_email,
    is_demo: prof.is_demo,
  });
});

