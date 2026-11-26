import type { Prisma } from "@prisma/client";

export interface GuideFilters {
  q: string;
  country: string; // country name or slug, or "general"
}

const text = (v: unknown, max = 100) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function parseGuideFilters(query: Record<string, unknown>): GuideFilters {
  return { q: text(query.q), country: text(query.country) };
}

export function buildGuideWhere(f: GuideFilters): Prisma.ApplicationGuideWhereInput {
  const and: Prisma.ApplicationGuideWhereInput[] = [{ is_active: true }];
  if (f.country) {
    if (f.country.toLowerCase() === "general") and.push({ country_id: null });
    else
      and.push({
        country: {
          OR: [
            { name: { equals: f.country, mode: "insensitive" } },
            { slug: { equals: f.country.toLowerCase() } },
          ],
        },
      });
  }
  if (f.q) {
    const contains = { contains: f.q, mode: "insensitive" as const };
    and.push({ OR: [{ title: contains }, { summary: contains }] });
  }
  return { AND: and };
}

export interface ProgressSummary {
  completed: number;
  total: number;
  percent: number;
  next_step_number: number | null;
}

/** Progress through a guide. Only steps that belong to the guide count. */
export function progressSummary(
  steps: Array<{ id: number; step_number: number }>,
  completedIds: Set<number>
): ProgressSummary {
  const ordered = [...steps].sort((a, b) => a.step_number - b.step_number);
  const done = ordered.filter((s) => completedIds.has(s.id)).length;
  const next = ordered.find((s) => !completedIds.has(s.id));
  return {
    completed: done,
    total: ordered.length,
    percent: ordered.length ? Math.round((done / ordered.length) * 100) : 0,
    next_step_number: next ? next.step_number : null,
  };
}

/**
 * Where a step's "go to" button should point. Pages that accept a country filter get it,
 * so a Germany guide sends students to German universities.
 */
export function stepActionPath(
  linkedPath: string | null,
  country: { name: string; slug: string } | null
): string | null {
  if (!linkedPath) return null;
  if (country && linkedPath === "/countries") return `/countries/${country.slug}`;
  if (country && ["/universities", "/professors", "/scholarships"].includes(linkedPath)) {
    return `${linkedPath}?country=${encodeURIComponent(country.name)}`;
  }
  return linkedPath;
}

const isoDate = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export function verificationFields(g: { last_verified_at: Date | null; next_review_date: Date | null }, today = new Date()) {
  const overdue = Boolean(g.next_review_date && g.next_review_date.getTime() < today.getTime());
  return {
    last_verified_at: isoDate(g.last_verified_at),
    next_review_date: isoDate(g.next_review_date),
    needs_review: !g.last_verified_at || overdue,
  };
}
