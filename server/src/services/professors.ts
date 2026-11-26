import type { Prisma } from "@prisma/client";

export interface ProfessorFilters {
  q: string;
  country: string;
  universityId: number | null;
  area: string;
  openOnly: boolean;
}

const text = (v: unknown, max = 100) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function parseProfessorFilters(query: Record<string, unknown>): ProfessorFilters {
  const uni = Number(query.university_id);
  return {
    q: text(query.q),
    country: text(query.country),
    universityId: Number.isInteger(uni) && uni > 0 ? uni : null,
    area: text(query.area),
    openOnly: query.open_only === "true",
  };
}

/**
 * Demo (fictional) profiles are shown only when `includeDemo` is true, which the routes
 * set outside production. Real students never see a made-up professor.
 */
export function buildProfessorWhere(f: ProfessorFilters, includeDemo: boolean): Prisma.ProfessorWhereInput {
  const and: Prisma.ProfessorWhereInput[] = [];
  if (!includeDemo) and.push({ is_demo: false });
  if (f.q) {
    const contains = { contains: f.q, mode: "insensitive" as const };
    and.push({
      OR: [
        { name: contains },
        { department: contains },
        { lab_name: contains },
        { university: { name: contains } },
        { research_areas: { some: { OR: [{ field_name: contains }, { keywords: contains }] } } },
      ],
    });
  }
  if (f.country) and.push({ university: { country: { equals: f.country, mode: "insensitive" } } });
  if (f.universityId) and.push({ university_id: f.universityId });
  if (f.area) {
    const contains = { contains: f.area, mode: "insensitive" as const };
    and.push({ research_areas: { some: { OR: [{ field_name: contains }, { keywords: contains }] } } });
  }
  if (f.openOnly) {
    and.push({
      OR: [
        { supervision_status: { contains: "recruiting", mode: "insensitive" } },
        { supervision_status: { contains: "open", mode: "insensitive" } },
        { supervision_status: { contains: "funded", mode: "insensitive" } },
      ],
    });
  }
  return and.length ? { AND: and } : {};
}

const isoDate = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export function serializeProfessor<
  T extends {
    name: string;
    last_verified_at: Date | null;
    next_review_date: Date | null;
    university?: { name: string; country: string } | null;
  }
>(p: T, today: Date = new Date()) {
  const overdue = Boolean(p.next_review_date && p.next_review_date.getTime() < today.getTime());
  return {
    ...p,
    last_verified_at: isoDate(p.last_verified_at),
    next_review_date: isoDate(p.next_review_date),
    needs_review: !p.last_verified_at || overdue,
  };
}

// ------------------------------------------------------------------ email draft

export interface DraftInput {
  purpose: string;
  intake: string;
  paper_title: string;
  background: string;
}

export interface DraftStudent {
  full_name: string;
  current_degree: string | null;
  previous_qualification: string | null;
  field_of_study: string | null;
  score_type: string | null;
  score_scale: number | null;
  score_value: number | null;
}

export interface DraftProfessor {
  name: string;
  university: { name: string } | null;
  research_areas: { field_name: string }[];
}

export const EMAIL_DISCLAIMER =
  "This is a draft for you to edit. Beyond Borders never sends emails for you. Check every detail, write the bracketed parts yourself, and send it from your own email account.";

export const EMAIL_TIPS = [
  "Read at least one of the professor's recent papers before writing, and say honestly what interested you.",
  "Keep it short: professors receive many emails. Aim for under 250 words.",
  "Attach a one-page academic CV and your transcripts as PDFs.",
  "Use your university email address if you have one.",
  "If there's no reply after about two weeks, send one short, polite follow-up in the same thread.",
];

/** Strip line breaks and trim, so form input can't break the email layout. */
const clean = (v: string, max: number) => v.replace(/\s+/g, " ").trim().slice(0, max);

function lastName(fullName: string): string {
  const parts = fullName.replace(/^(dr\.?|prof\.?|professor)\s+/i, "").trim().split(/\s+/);
  return parts[parts.length - 1] || fullName;
}

function gradesPhrase(s: DraftStudent): string {
  if (s.score_value == null) return "";
  if (s.score_type === "percentage") return ` (${s.score_value}%)`;
  return ` (CGPA ${s.score_value}/${s.score_scale ?? 4})`;
}

/**
 * A plain template, not AI. Anything the student must write honestly themselves is left
 * in [square brackets] instead of being invented.
 */
export function buildEmailDraft(prof: DraftProfessor, student: DraftStudent | null, input: DraftInput) {
  const purpose = clean(input.purpose, 80) || "prospective research student";
  const intake = clean(input.intake, 40) || "[intake, e.g. Fall 2027]";
  const paper = clean(input.paper_title, 300);
  const background = clean(input.background, 1200);
  const areas = prof.research_areas.map((a) => a.field_name).join(", ") || "[the professor's research area]";
  const uniName = prof.university?.name ?? "[university]";

  const name = student?.full_name ?? "[Your full name]";
  const degree = student?.previous_qualification || student?.current_degree || "[your degree]";
  const field = student?.field_of_study ? ` in ${student.field_of_study}` : "";
  const grades = student ? gradesPhrase(student) : "";

  const paperLine = paper
    ? `I read your paper "${paper}". [Write one or two honest sentences about what you found interesting in it and why.]`
    : "[Mention one of the professor's recent papers you have read, and what interested you about it.]";

  const backgroundLine =
    background || "[Describe your most relevant project or experience in two or three sentences, with concrete results.]";

  const subject = `Prospective ${purpose} for ${intake}: ${name}`;

  const body = `Dear Professor ${lastName(prof.name)},

My name is ${name}, and I hold / am completing ${degree}${field}${grades}. I am writing to ask whether you might be accepting a ${purpose} in your group at ${uniName} for the ${intake} intake.

${paperLine}

${backgroundLine} I am particularly interested in ${areas}, and I would be glad to contribute to your group's work in this area.

I have attached my CV and transcripts. If you are considering new students, I would be grateful for the chance to discuss possible research directions.

Thank you for your time.

Kind regards,
${name}
[Your email address]
[Link to your CV, GitHub or portfolio]`;

  return { subject, body, tips: EMAIL_TIPS, disclaimer: EMAIL_DISCLAIMER };
}
