import type { Prisma } from "@prisma/client";

export const SORT_OPTIONS = [
  { value: "name", label: "Name (A-Z)" },
  { value: "tuition_low", label: "Lowest tuition first" },
  { value: "living_low", label: "Lowest living cost first" },
] as const;

export type CountrySort = (typeof SORT_OPTIONS)[number]["value"];

export const TUITION_BUDGET_OPTIONS_USD = [0, 5000, 10000, 20000, 40000];
export const LIVING_BUDGET_OPTIONS_USD = [500, 800, 1000, 1500, 2000];

export interface CountryFilters {
  q: string;
  maxTuition: number | null;
  maxLiving: number | null;
  sort: CountrySort;
}

function nonNegativeInt(value: unknown): number | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 ? n : null;
}

/** Read filters from a query string, ignoring anything invalid (same rules as the old Flask module). */
export function parseCountryFilters(query: Record<string, unknown>): CountryFilters {
  const sortRaw = typeof query.sort === "string" ? query.sort : "name";
  const sort = (SORT_OPTIONS.some((o) => o.value === sortRaw) ? sortRaw : "name") as CountrySort;
  const q = typeof query.q === "string" ? query.q.trim().slice(0, 100) : "";
  return {
    q,
    maxTuition: nonNegativeInt(query.max_tuition),
    maxLiving: nonNegativeInt(query.max_living),
    sort,
  };
}

export function buildCountryWhere(f: CountryFilters): Prisma.CountryWhereInput {
  const where: Prisma.CountryWhereInput = { is_active: true };
  if (f.q) {
    const contains = { contains: f.q, mode: "insensitive" as const };
    where.OR = [
      { name: contains },
      { tagline: contains },
      { overview: contains },
      { education_system: contains },
    ];
  }
  if (f.maxTuition !== null) where.tuition_min_usd = { lte: f.maxTuition };
  if (f.maxLiving !== null) where.living_cost_monthly_min_usd = { lte: f.maxLiving };
  return where;
}

export function buildCountryOrderBy(sort: CountrySort): Prisma.CountryOrderByWithRelationInput[] {
  if (sort === "tuition_low") return [{ tuition_min_usd: "asc" }, { name: "asc" }];
  if (sort === "living_low") return [{ living_cost_monthly_min_usd: "asc" }, { name: "asc" }];
  return [{ display_order: "asc" }, { name: "asc" }];
}

/** True when a record was never verified or its review date has passed. */
export function needsReview(
  c: { last_verified_at: Date | null; next_review_date: Date | null },
  today: Date = new Date()
): boolean {
  if (!c.last_verified_at) return true;
  return Boolean(c.next_review_date && c.next_review_date.getTime() < today.getTime());
}

const isoDate = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

/** Shape a country for the API: plain dates, review flag, and links to other modules. */
export function serializeCountry<
  T extends { name: string; last_verified_at: Date | null; next_review_date: Date | null }
>(c: T) {
  const name = encodeURIComponent(c.name);
  return {
    ...c,
    last_verified_at: isoDate(c.last_verified_at),
    next_review_date: isoDate(c.next_review_date),
    needs_review: needsReview(c),
    links: {
      universities: `/universities?country=${name}`,
      professors: `/professors?country=${name}`,
      visa: "/visa",
      guide: `/guide?country=${name}`,
      community: `/community?country=${name}`,
    },
  };
}
