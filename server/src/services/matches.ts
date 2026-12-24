import { prisma } from "../db/prisma.js";
import {
  buildScholarshipWhere,
  evaluateMatch,
  serializeScholarship,
  startOfToday,
  timelineStatus,
  type MatchProfile,
} from "./scholarships.js";

/** The profile fields the scholarship matcher reads, for one student. */
export async function loadMatchProfile(
  userId: number
): Promise<(MatchProfile & { preferred_destination: string | null }) | null> {
  return prisma.studentProfile.findUnique({
    where: { user_id: userId },
    select: {
      nationality: true,
      score_type: true,
      score_scale: true,
      score_value: true,
      field_of_study: true,
      english_test: true,
      english_score: true,
      preferred_destination: true,
    },
  });
}

/** Every open or upcoming scholarship with this student's match, preferred destination first. */
export async function studentMatches(userId: number, today: Date = startOfToday()) {
  const profile = await loadMatchProfile(userId);
  if (!profile) return null;
  const preferred = profile.preferred_destination?.toLowerCase();
  const items = await prisma.scholarship.findMany({
    where: buildScholarshipWhere({ q: "", country: "", degree: "", category: "", includeClosed: false }, today),
    orderBy: [{ closing_date: "asc" }],
    include: { eligibility: true },
  });
  return items
    .map((s) => ({
      ...serializeScholarship(s, today),
      match: evaluateMatch(profile, s.eligibility, timelineStatus(s.opening_date, s.closing_date, today)),
    }))
    .sort((a, b) => {
      const pa = a.country.toLowerCase() === preferred ? 0 : 1;
      const pb = b.country.toLowerCase() === preferred ? 0 : 1;
      return pa - pb || b.match.score - a.match.score;
    });
}

export interface AssistantMatch {
  name: string;
  country: string;
  degree_level: string;
  status: string;
  opens: string | null;
  closes: string;
  label: string;
  met: string[];
  not_met: string[];
  check: string[];
  link: string;
  verified: boolean;
}

/** The student's best open matches, in the shape the AI service reads (no personal data). */
export async function matchesForAssistant(userId: number, limit = 8): Promise<AssistantMatch[]> {
  const all = await studentMatches(userId);
  if (!all) return [];
  const cut = (list: string[]) => list.slice(0, 6).map((x) => x.slice(0, 300));
  return all
    .filter((m) => m.timeline_status !== "Closed")
    .slice(0, limit)
    .map((m) => ({
      name: m.name,
      country: m.country,
      degree_level: m.degree_level,
      status: m.timeline_status,
      opens: m.opening_date,
      closes: m.closing_date ?? "",
      label: m.match.label,
      met: cut(m.match.met),
      not_met: cut(m.match.not_met),
      check: cut(m.match.needs_confirmation),
      link: `/scholarships/${m.id}`,
      verified: !m.needs_review,
    }));
}
