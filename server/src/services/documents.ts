import { z } from "zod";
import { DOC_TYPES, findGuide, type DocumentGuide } from "../data/documentGuides.js";

export const STATUSES = ["Not started", "In progress", "Ready"] as const;

export const DRAFT_DISCLAIMER =
  "This is a starting point, not a finished document. Check every fact, replace every [bracketed] part with your own words, and make sure it sounds like you before you submit it.";

export const statusSchema = z
  .object({
    status: z.enum(STATUSES).optional(),
    checklist_done: z.array(z.number().int().min(0).max(50)).max(50).optional(),
    notes: z.string().max(4000).optional().nullable(),
  })
  .strict();

export const draftSchema = z
  .object({
    doc_type: z.string().refine((v) => findGuide(v)?.ai_supported === true, "Drafting help is only for SOP, CV, LOR, motivation letter and research proposal."),
    action: z.enum(["draft", "improve"]).default("draft"),
    user_input: z
      .string()
      .trim()
      .min(40, "Tell us at least a few real details (40 characters or more), so nothing has to be invented.")
      .max(8000),
    target_university: z.string().trim().max(255).optional().default(""),
    target_program: z.string().trim().max(255).optional().default(""),
  })
  .strict();

export type DraftRequest = z.infer<typeof draftSchema>;

export interface DraftProfile {
  full_name: string;
  current_degree: string | null;
  previous_qualification: string | null;
  field_of_study: string | null;
  score_type: string | null;
  score_scale: number | null;
  score_value: number | null;
  english_test: string | null;
  english_score: number | null;
  preferred_destination: string | null;
}

/** Facts from the student's saved profile only. The browser can't override them. */
export function profileFacts(p: DraftProfile | null): string[] {
  if (!p) return [];
  const facts = [`Name: ${p.full_name}`];
  const degree = p.previous_qualification || p.current_degree;
  if (degree) facts.push(`Degree: ${degree}${p.field_of_study ? ` (${p.field_of_study})` : ""}`);
  if (p.score_value != null) {
    facts.push(p.score_type === "percentage" ? `Grades: ${p.score_value}%` : `CGPA: ${p.score_value} out of ${p.score_scale ?? 4}`);
  }
  if (p.english_test && p.english_test !== "None" && p.english_score != null) facts.push(`${p.english_test}: ${p.english_score}`);
  if (p.preferred_destination) facts.push(`Preferred destination: ${p.preferred_destination}`);
  return facts;
}

/**
 * The no-AI fallback: an outline built from the guide's structure. It never writes claims;
 * it organises what the student gave us and marks every gap for them to fill.
 */
export function buildOutline(guide: DocumentGuide, req: DraftRequest, facts: string[]): string {
  const target = [req.target_program, req.target_university].filter(Boolean).join(" at ") || "[programme and university]";
  const lines: string[] = [
    `${guide.title}: working outline`,
    `For: ${target}`,
    "",
    "Your details (from your profile):",
    ...(facts.length ? facts.map((f) => `- ${f}`) : ["- [Complete your profile so your details appear here]"]),
    "",
    "What you told us:",
    req.user_input,
    "",
    "Suggested structure. Write each part in your own words:",
  ];
  guide.structure.forEach((section, i) => {
    lines.push("", `${i + 1}. ${section}`, `   [Write this part using only true details from above. Add specifics: names, numbers, results.]`);
  });
  lines.push("", "Before you submit, check:", ...guide.checklist.map((c) => `- ${c}`));
  if (guide.mistakes_to_avoid.length) lines.push("", "Avoid:", ...guide.mistakes_to_avoid.map((m) => `- ${m}`));
  return lines.join("\n");
}

export function isDocType(v: string): boolean {
  return DOC_TYPES.includes(v);
}

/** Clean up a ticked-items list: unique, sorted, and within the guide's checklist. */
export function cleanChecklist(done: number[], guide: DocumentGuide): number[] {
  return [...new Set(done)].filter((i) => i < guide.checklist.length).sort((a, b) => a - b);
}
