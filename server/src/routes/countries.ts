import { Router, type Request, type Response } from "express";
import { prisma } from "../db/prisma.js";
import {
  LIVING_BUDGET_OPTIONS_USD,
  SORT_OPTIONS,
  TUITION_BUDGET_OPTIONS_USD,
  buildCountryOrderBy,
  buildCountryWhere,
  parseCountryFilters,
  serializeCountry,
} from "../services/countries.js";

// Module 2: Country Explorer. Public, read-only: no login needed to browse destinations.
export const countriesRouter = Router();

// Number of universities per country (Module 3), keyed by lower-case country name.
async function universityCounts(): Promise<Map<string, number>> {
  const rows = await prisma.university.groupBy({ by: ["country"], _count: { _all: true } });
  const counts = new Map<string, number>();
  for (const r of rows) {
    const key = r.country.toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + r._count._all);
  }
  return counts;
}

countriesRouter.get("/countries", async (req: Request, res: Response) => {
  const filters = parseCountryFilters(req.query as Record<string, unknown>);
  const countries = await prisma.country.findMany({
    where: buildCountryWhere(filters),
    orderBy: buildCountryOrderBy(filters.sort),
    include: { intakes: { orderBy: { display_order: "asc" } } },
  });
  const counts = await universityCounts();
  res.json({
    count: countries.length,
    data: countries.map((c) => ({
      ...serializeCountry(c),
      universities_count: counts.get(c.name.toLowerCase()) ?? 0,
    })),
  });
});

countriesRouter.get("/countries/filters", async (_req: Request, res: Response) => {
  const countries = await prisma.country.findMany({
    where: { is_active: true },
    orderBy: [{ display_order: "asc" }, { name: "asc" }],
    select: { id: true, name: true, slug: true, flag_emoji: true },
  });
  res.json({
    countries,
    sort_options: SORT_OPTIONS,
    tuition_budget_options_usd: TUITION_BUDGET_OPTIONS_USD,
    living_budget_options_usd: LIVING_BUDGET_OPTIONS_USD,
  });
});

// Accepts either a numeric id (/countries/1) or a slug (/countries/germany).
countriesRouter.get("/countries/:idOrSlug", async (req: Request, res: Response) => {
  const key = String(req.params.idOrSlug).toLowerCase();
  const where = /^\d+$/.test(key) ? { id: Number(key), is_active: true } : { slug: key, is_active: true };
  const country = await prisma.country.findFirst({
    where,
    include: { intakes: { orderBy: { display_order: "asc" } } },
  });
  if (!country) {
    res.status(404).json({ error: "Country not found." });
    return;
  }
  const counts = await universityCounts();
  res.json({
    data: { ...serializeCountry(country), universities_count: counts.get(country.name.toLowerCase()) ?? 0 },
  });
});
