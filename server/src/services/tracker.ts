import { z } from "zod";

export const STATUSES = [
  "Planning",
  "Documents Pending",
  "Ready to Apply",
  "Submitted",
  "Under Review",
  "Interview",
  "Accepted",
  "Rejected",
] as const;
export type Status = (typeof STATUSES)[number];

export const DEGREE_LEVELS = ["Bachelor's", "Master's", "PhD", "Other"] as const;
export const INTERVIEW_STATUSES = ["Not scheduled", "Scheduled", "Completed", "Not required"] as const;
export const DECISIONS = ["Pending", "Offer received", "Conditional offer", "Waitlisted", "Declined"] as const;

const IN_PROGRESS: Status[] = ["Planning", "Documents Pending", "Ready to Apply"];
const SENT: Status[] = ["Submitted", "Under Review", "Interview", "Accepted"];

// ------------------------------------------------------------------ input validation

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the date format YYYY-MM-DD.")
  // JavaScript quietly turns 30 February into 2 March, so check the date survives a round trip.
  .refine((v) => {
    const d = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
  }, "That date doesn't exist.");

const optionalDate = z.union([isoDate, z.literal(""), z.null()]).transform((v) => (v ? new Date(`${v}T00:00:00Z`) : null));
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((v) => (v ? v : null));

// Only http(s) links, so a "portal link" can't run code when clicked.
const portalUrl = z
  .union([z.string().trim().max(500).url("Enter a full link starting with https://"), z.literal(""), z.null()])
  .refine((v) => !v || /^https?:\/\//i.test(v), "Links must start with http:// or https://")
  .transform((v) => (v ? v : null));

const checklist = z
  .array(z.object({ name: z.string().trim().min(1).max(120), done: z.boolean() }).strict())
  .max(40);

const fields = {
  university_id: z.number().int().positive().nullable(),
  custom_university_name: optionalText(255),
  program_name: z.string().trim().min(2, "Enter the programme name.").max(255),
  degree_level: z.enum(DEGREE_LEVELS),
  application_deadline: optionalDate,
  scholarship_deadline: optionalDate,
  submission_date: optionalDate,
  status: z.enum(STATUSES),
  interview_status: z.enum(INTERVIEW_STATUSES),
  admission_decision: z.enum(DECISIONS),
  portal_url: portalUrl,
  application_fee_paid: z.boolean(),
  notes: optionalText(4000),
  checklist,
};

export const createSchema = z
  .object(fields)
  .partial()
  .required({ program_name: true })
  .strict()
  .refine((d) => d.university_id || d.custom_university_name, {
    message: "Choose a university from the list or type its name.",
    path: ["custom_university_name"],
  });

export const updateSchema = z.object(fields).partial().strict();
export const statusSchema = z.object({ status: z.enum(STATUSES) }).strict();

// ------------------------------------------------------------------ rules

export function startOfToday(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/** When an application moves to Submitted without a date, record today. */
export function withSubmissionDate<T extends { status?: string; submission_date?: Date | null }>(
  data: T,
  existingSubmission: Date | null,
  today: Date = startOfToday()
): T {
  if (data.status === "Submitted" && !existingSubmission && !data.submission_date) {
    return { ...data, submission_date: today };
  }
  return data;
}

export type Urgency = "none" | "passed" | "urgent" | "soon" | "later" | "done";

/**
 * Deadline urgency. Once an application has been sent (or decided), its deadline no longer
 * matters, so it isn't flagged red (the old app kept warning about submitted applications).
 */
export function urgencyFor(deadline: Date | null, status: string, today: Date = startOfToday()) {
  if (!deadline) return { days_left: null, urgency: "none" as Urgency };
  const days = Math.round((deadline.getTime() - today.getTime()) / 86_400_000);
  if (SENT.includes(status as Status) || status === "Rejected") return { days_left: days, urgency: "done" as Urgency };
  if (days < 0) return { days_left: days, urgency: "passed" as Urgency };
  if (days <= 7) return { days_left: days, urgency: "urgent" as Urgency };
  if (days <= 30) return { days_left: days, urgency: "soon" as Urgency };
  return { days_left: days, urgency: "later" as Urgency };
}

export interface AppRow {
  status: string;
  application_deadline: Date | null;
}

export function trackerMetrics(apps: AppRow[], today: Date = startOfToday()) {
  let urgent = 0;
  let passed = 0;
  for (const a of apps) {
    const u = urgencyFor(a.application_deadline, a.status, today).urgency;
    if (u === "urgent") urgent++;
    if (u === "passed") passed++;
  }
  return {
    total: apps.length,
    in_progress: apps.filter((a) => IN_PROGRESS.includes(a.status as Status)).length,
    submitted: apps.filter((a) => SENT.includes(a.status as Status)).length,
    accepted: apps.filter((a) => a.status === "Accepted").length,
    urgent_deadlines: urgent,
    missed_deadlines: passed,
  };
}

const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export function serializeApplication<
  T extends {
    application_deadline: Date | null;
    scholarship_deadline: Date | null;
    submission_date: Date | null;
    status: string;
    checklist: unknown;
    custom_university_name: string | null;
    university?: { name: string; country: string } | null;
  }
>(a: T, today: Date = startOfToday()) {
  const items = Array.isArray(a.checklist) ? (a.checklist as Array<{ name: string; done: boolean }>) : [];
  return {
    ...a,
    application_deadline: iso(a.application_deadline),
    scholarship_deadline: iso(a.scholarship_deadline),
    submission_date: iso(a.submission_date),
    university_name: a.university?.name ?? a.custom_university_name ?? "Unnamed university",
    country: a.university?.country ?? null,
    checklist: items,
    checklist_done: items.filter((i) => i.done).length,
    ...urgencyFor(a.application_deadline, a.status, today),
  };
}

/** A sensible starting checklist for a new application. */
export const DEFAULT_CHECKLIST = [
  "Transcripts",
  "Degree certificate",
  "CV",
  "Statement of purpose",
  "Letters of recommendation",
  "English test score",
  "Passport copy",
].map((name) => ({ name, done: false }));
