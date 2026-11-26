import { Router, type Request, type Response } from "express";
import { prisma } from "../db/prisma.js";
import {
  buildUniversityWhere,
  parseUniversityFilters,
  serializeUniversity,
} from "../services/universities.js";

// Module 3: University Explorer. Public, read-only.
export const universitiesRouter = Router();

universitiesRouter.get("/universities", async (req: Request, res: Response) => {
  const filters = parseUniversityFilters(req.query as Record<string, unknown>);
  const universities = await prisma.university.findMany({
    where: buildUniversityWhere(filters),
    orderBy: [{ name: "asc" }],
  });
  res.json({ count: universities.length, data: universities.map(serializeUniversity) });
});

universitiesRouter.get("/universities/filters", async (_req: Request, res: Response) => {
  const rows = await prisma.university.findMany({
    distinct: ["country"],
    select: { country: true },
    orderBy: { country: "asc" },
  });
  res.json({ countries: rows.map((r) => r.country) });
});

universitiesRouter.get("/universities/:id", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(404).json({ error: "University not found." });
    return;
  }
  const university = await prisma.university.findUnique({ where: { id } });
  if (!university) {
    res.status(404).json({ error: "University not found." });
    return;
  }
  // Country details from Module 2, joined by name (as in the original app).
  const country = await prisma.country.findFirst({
    where: { name: { equals: university.country, mode: "insensitive" }, is_active: true },
    select: { name: true, slug: true, flag_emoji: true, tuition_summary: true, living_cost_summary: true },
  });
  res.json({ data: { ...serializeUniversity(university), country_info: country } });
});
