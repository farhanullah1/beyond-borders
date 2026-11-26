import type { Prisma } from "@prisma/client";

export interface UniversityFilters {
  q: string;
  country: string;
}

const text = (v: unknown, max = 100) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function parseUniversityFilters(query: Record<string, unknown>): UniversityFilters {
  return { q: text(query.q), country: text(query.country) };
}

/** Search name or city; filter by exact country name (case-insensitive). */
export function buildUniversityWhere(f: UniversityFilters): Prisma.UniversityWhereInput {
  const where: Prisma.UniversityWhereInput = {};
  if (f.q) {
    const contains = { contains: f.q, mode: "insensitive" as const };
    where.OR = [{ name: contains }, { city: contains }];
  }
  if (f.country) where.country = { equals: f.country, mode: "insensitive" };
  return where;
}

/** "Technical University of Munich (TUM)" -> "TUM"; "Stanford University" -> "SU". */
export function universityInitials(name: string): string {
  const inBrackets = name.match(/\(([^)]+)\)/);
  if (inBrackets) return inBrackets[1].slice(0, 4).toUpperCase();
  const skip = new Set(["of", "di", "the", "and", "de", "der"]);
  const letters = name
    .split(/\s+/)
    .filter((w) => w && !skip.has(w.toLowerCase()))
    .map((w) => w[0]);
  return letters.join("").slice(0, 3).toUpperCase();
}

export function serializeUniversity<T extends { name: string; country: string }>(u: T) {
  return {
    ...u,
    initials: universityInitials(u.name),
    links: {
      professors: `/professors?university=${encodeURIComponent(u.name)}`,
      country: `/countries?q=${encodeURIComponent(u.country)}`,
    },
  };
}
