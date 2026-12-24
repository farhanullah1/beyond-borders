import type { Prisma } from "@prisma/client";

export const DEGREE_LEVELS = ["Bachelor", "Master", "PhD"] as const;
export const CATEGORIES = [
  "Fully funded",
  "Partially funded",
  "Merit-based",
  "Need-based",
  "Government-funded",
  "University-funded",
  "Research-based",
] as const;

export const MATCH_DISCLAIMER =
  "This is a guide to possible eligibility only. It does not guarantee a scholarship or admission. Always confirm on the official page.";

// ------------------------------------------------------------------ list filters

export interface ScholarshipFilters {
  q: string;
  country: string;
  degree: string;
  category: string;
  includeClosed: boolean;
}

const text = (v: unknown, max = 100) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function parseScholarshipFilters(query: Record<string, unknown>): ScholarshipFilters {
  const degree = text(query.degree);
  const category = text(query.category);
  return {
    q: text(query.q),
    country: text(query.country),
    degree: DEGREE_LEVELS.some((d) => d === degree) ? degree : "",
    category: CATEGORIES.some((c) => c === category) ? category : "",
    includeClosed: query.include_closed === "true",
  };
}

/** Start of today (UTC), so a scholarship closing today still counts as open. */
export function startOfToday(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function buildScholarshipWhere(f: ScholarshipFilters, today: Date = startOfToday()): Prisma.ScholarshipWhereInput {
  // Scholarships found automatically may be waiting for an admin's review: never public.
  const and: Prisma.ScholarshipWhereInput[] = [{ is_published: true }];
  // Never show a closed or expired scholarship as available unless the student asks for it.
  if (!f.includeClosed) {
    and.push({ closing_date: { gte: today } }, { verification_status: { not: "Expired opportunity" } });
  }
  if (f.country) and.push({ country: { equals: f.country, mode: "insensitive" } });
  if (f.degree) {
    // Combined levels appear under each level they name: "Master/PhD" for Master or PhD (not Bachelor),
    // "Bachelor/Master" for Bachelor or Master, and "All levels" everywhere.
    const levels = f.degree === "Bachelor" ? ["Bachelor", "Bachelor/Master", "All levels"]
      : f.degree === "Master" ? ["Master", "Master/PhD", "Bachelor/Master", "All levels"]
      : [f.degree, "Master/PhD", "All levels"];
    and.push({ degree_level: { in: levels } });
  }
  if (f.category) and.push({ scholarship_category: f.category });
  if (f.q) {
    const contains = { contains: f.q, mode: "insensitive" as const };
    and.push({
      OR: [{ name: contains }, { funding_organization: contains }, { university_name: contains }, { country: contains }],
    });
  }
  return { AND: and };
}

// ------------------------------------------------------------------ timeline

export type TimelineStatus = "Upcoming" | "Open" | "Closed";

export function timelineStatus(opening: Date, closing: Date, today: Date = startOfToday()): TimelineStatus {
  if (today.getTime() < opening.getTime()) return "Upcoming";
  if (today.getTime() > closing.getTime()) return "Closed";
  return "Open";
}

export function daysUntil(date: Date, today: Date = startOfToday()): number {
  return Math.round((date.getTime() - today.getTime()) / 86_400_000);
}

// ------------------------------------------------------------------ eligibility matching

export interface MatchProfile {
  nationality: string | null;
  score_type: string | null;
  score_scale: number | null;
  score_value: number | null;
  field_of_study: string | null;
  english_test: string | null;
  english_score: number | null;
}

export interface MatchEligibility {
  eligible_nationalities: unknown;
  min_cgpa: number | null;
  eligible_fields: unknown;
  english_requirement_type: string | null;
  min_ielts_score: number | null;
  min_toefl_score: number | null;
  requires_professor_acceptance: boolean;
  additional_notes: string | null;
}

export type MatchLabel =
  | "Strong potential match"
  | "Possibly eligible: confirm details"
  | "Requirements not met"
  | "Closed";

export interface MatchResult {
  label: MatchLabel;
  score: number;
  met: string[];
  not_met: string[];
  needs_confirmation: string[];
  disclaimer: string;
}

// Country name -> nationality word. The profile stores "Pakistan"; scholarships list "Pakistani".
const DEMONYMS: Record<string, string> = {
  pakistan: "pakistani",
  india: "indian",
  bangladesh: "bangladeshi",
  afghanistan: "afghan",
  "sri lanka": "sri lankan",
  nepal: "nepali",
  china: "chinese",
  iran: "iranian",
  egypt: "egyptian",
  nigeria: "nigerian",
  "united states": "american",
};
const OPEN_TO_ALL = ["all international", "all countries", "all nationalities"];

const asStringList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

function nationalityForms(nationality: string): string[] {
  const n = nationality.trim().toLowerCase();
  const forms = new Set([n]);
  if (DEMONYMS[n]) forms.add(DEMONYMS[n]);
  for (const [country, demonym] of Object.entries(DEMONYMS)) if (demonym === n) forms.add(country);
  return [...forms];
}

/** Convert a CGPA on any scale to the 4.0 scale used by scholarships. Percentages aren't converted. */
export function cgpaOn4(profile: Pick<MatchProfile, "score_type" | "score_scale" | "score_value">): number | null {
  if (profile.score_value == null) return null;
  if ((profile.score_type ?? "cgpa") === "percentage") return null;
  const scale = profile.score_scale && profile.score_scale > 0 ? profile.score_scale : 4;
  if (profile.score_value > scale) return null; // inconsistent input: don't guess
  return Math.round((profile.score_value / scale) * 4 * 100) / 100;
}

export function evaluateMatch(
  profile: MatchProfile,
  elig: MatchEligibility | null,
  status: TimelineStatus,
  expired = false
): MatchResult {
  const met: string[] = [];
  const notMet: string[] = [];
  const confirm: string[] = [];

  if (!elig) {
    confirm.push("Detailed eligibility rules aren't available. Check the official page.");
  } else {
    // Nationality
    const allowed = asStringList(elig.eligible_nationalities);
    const nat = profile.nationality?.trim();
    if (!nat) {
      confirm.push("Add your nationality to your profile to check this.");
    } else {
      const forms = nationalityForms(nat);
      const lower = allowed.map((a) => a.toLowerCase());
      if (lower.some((a) => forms.includes(a) || OPEN_TO_ALL.includes(a))) {
        met.push(`Nationality is eligible (${nat})`);
      } else if (allowed.length > 0) {
        // Lists like "Developing Countries" can't be decided automatically, so we never mark them as failed.
        confirm.push(`Check whether ${nat} is covered by: ${allowed.join(", ")}.`);
      } else {
        confirm.push("Eligible nationalities aren't listed. Check the official page.");
      }
    }

    // Grades
    const gpa = cgpaOn4(profile);
    if (elig.min_cgpa == null) {
      confirm.push("No fixed minimum grade is published. Selection is competitive.");
    } else if (profile.score_value == null) {
      confirm.push(`Add your grades to your profile to check the minimum (${elig.min_cgpa} out of 4.0).`);
    } else if (gpa == null) {
      confirm.push(`Your grades are a percentage. Check how they compare with the minimum CGPA of ${elig.min_cgpa} out of 4.0.`);
    } else if (gpa >= elig.min_cgpa) {
      met.push(`Grades meet the minimum (${gpa.toFixed(2)} ≥ ${elig.min_cgpa} out of 4.0)`);
    } else {
      notMet.push(`Grades are below the published minimum (${gpa.toFixed(2)} < ${elig.min_cgpa} out of 4.0)`);
    }

    // Field of study
    const fields = asStringList(elig.eligible_fields);
    const field = profile.field_of_study?.trim();
    if (!field) {
      confirm.push("Add your field of study to your profile to check this.");
    } else if (
      fields.some((f) => {
        const a = f.toLowerCase();
        const b = field.toLowerCase();
        return a === "all fields" || a.includes(b) || b.includes(a);
      })
    ) {
      met.push(`Field of study fits (${field})`);
    } else {
      confirm.push(`Check whether ${field} qualifies. Listed fields: ${fields.join(", ") || "not stated"}.`);
    }

    // English
    const test = (profile.english_test ?? "None").toUpperCase();
    const score = profile.english_score;
    const required = elig.english_requirement_type ?? "the stated English requirement";
    if (test === "NONE" || score == null) {
      confirm.push(`No English test score in your profile. Requirement: ${required}.`);
    } else if (test === "IELTS" && elig.min_ielts_score != null) {
      if (score >= elig.min_ielts_score) met.push(`IELTS score meets the minimum (${score} ≥ ${elig.min_ielts_score})`);
      else notMet.push(`IELTS score is below the minimum (${score} < ${elig.min_ielts_score})`);
    } else if (test === "TOEFL" && elig.min_toefl_score != null) {
      if (score >= elig.min_toefl_score) met.push(`TOEFL score meets the minimum (${score} ≥ ${elig.min_toefl_score})`);
      else notMet.push(`TOEFL score is below the minimum (${score} < ${elig.min_toefl_score})`);
    } else {
      confirm.push(`Check whether your ${profile.english_test} score is accepted. Requirement: ${required}.`);
    }

    if (elig.requires_professor_acceptance) {
      confirm.push("You may need a supervisor's acceptance letter before applying.");
    }
    if (elig.additional_notes) confirm.push(`Also check: ${elig.additional_notes}`);
  }

  let label: MatchLabel;
  let score: number;
  if (status === "Closed" || expired) {
    label = "Closed";
    score = 0;
  } else {
    // Share of checks passed; "needs confirmation" counts half. Used for the match ring.
    const checks = met.length + notMet.length + confirm.length;
    const ratio = checks === 0 ? 0.5 : (met.length + 0.5 * confirm.length) / checks;
    if (notMet.length > 0) {
      label = "Requirements not met";
      score = Math.min(40, Math.round(ratio * 100));
    } else if (confirm.length === 0) {
      label = "Strong potential match";
      score = 100;
    } else {
      label = "Possibly eligible: confirm details";
      score = Math.max(50, Math.min(95, Math.round(ratio * 100)));
    }
  }

  return { label, score, met, not_met: notMet, needs_confirmation: confirm, disclaimer: MATCH_DISCLAIMER };
}

// ------------------------------------------------------------------ serialization

const isoDate = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export function serializeScholarship<
  T extends {
    opening_date: Date;
    closing_date: Date;
    last_verified_at: Date | null;
    next_review_date: Date | null;
    verification_status: string;
  }
>(s: T, today: Date = startOfToday()) {
  const status = timelineStatus(s.opening_date, s.closing_date, today);
  const neverVerified = !s.last_verified_at;
  const overdue = Boolean(s.next_review_date && s.next_review_date.getTime() < today.getTime());
  return {
    ...s,
    opening_date: isoDate(s.opening_date),
    closing_date: isoDate(s.closing_date),
    last_verified_at: isoDate(s.last_verified_at),
    next_review_date: isoDate(s.next_review_date),
    timeline_status: status,
    days_until_close: status === "Closed" ? null : daysUntil(s.closing_date, today),
    needs_review: neverVerified || overdue,
  };
}
