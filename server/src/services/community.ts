import { z } from "zod";
import { authorDisplay } from "./moderation.js";

export const CATEGORIES = [
  "Application Questions",
  "University Discussion",
  "Scholarship Experiences",
  "Accommodation & Student Life",
  "Visa & Pre-Departure",
  "Student Stories",
  "Scam Alerts",
] as const;

export const REPORT_REASONS = {
  scam: "Scam or fraud",
  misleading_claim: "Misleading admission or scholarship claim",
  spam: "Spam or advertising",
  personal_info: "Shares private personal information",
  harassment: "Harassment or abuse",
  other: "Something else",
} as const;

export const SORTS = ["recent", "helpful", "unanswered"] as const;

export const LIMITS = {
  postsPerHour: 5,
  repliesPerHour: 15,
  reportsToAutoHide: 3,
  perPage: 10,
  maxPerPage: 50,
};

// Account for platform-written starter posts. Nobody can log in to it.
export const TEAM_EMAIL = "community@beyondborders.local";

export const postSchema = z
  .object({
    title: z.string().trim().min(8, "Title must be at least 8 characters.").max(200),
    body: z.string().trim().min(20, "Please write at least 20 characters.").max(5000),
    category: z.enum(CATEGORIES, { errorMap: () => ({ message: "Please choose a category." }) }),
    country: z.string().trim().max(100).optional().nullable().transform((v) => v || null),
    university_id: z.number().int().positive().optional().nullable().transform((v) => v ?? null),
  })
  .strict();

export const replySchema = z.object({ body: z.string().trim().min(2, "Reply is too short.").max(2000) }).strict();

export const reportSchema = z
  .object({
    target_type: z.enum(["post", "reply"]),
    target_id: z.number().int().positive(),
    reason: z.enum(Object.keys(REPORT_REASONS) as [keyof typeof REPORT_REASONS, ...Array<keyof typeof REPORT_REASONS>]),
    details: z.string().trim().max(1000).optional().nullable().transform((v) => v || null),
  })
  .strict();

export const moderateSchema = z
  .object({
    action: z.enum(["approve", "remove"]),
    note: z.string().trim().max(1000).optional().nullable(),
  })
  .strict();

export interface ListQuery {
  q: string;
  category: string;
  country: string;
  sort: (typeof SORTS)[number];
  page: number;
  perPage: number;
}

const text = (v: unknown, max = 100) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function parseListQuery(query: Record<string, unknown>): ListQuery {
  const sort = SORTS.find((s) => s === query.sort) ?? "recent";
  const page = Math.max(1, Math.floor(Number(query.page)) || 1);
  const perPage = Math.min(LIMITS.maxPerPage, Math.max(1, Math.floor(Number(query.per_page)) || LIMITS.perPage));
  const category = text(query.category);
  return {
    q: text(query.q),
    category: CATEGORIES.some((c) => c === category) ? category : "",
    country: text(query.country),
    sort,
    page,
    perPage,
  };
}

/** Who can see a held post or reply: moderators, and the author while it's under review. */
export function canView(
  item: { status: string; user_id: number },
  viewerId: number | null,
  isModerator: boolean
): boolean {
  if (item.status === "approved") return true;
  if (isModerator) return true;
  return viewerId === item.user_id && (item.status === "pending_review" || item.status === "flagged");
}

const STATUS_NOTES: Record<string, string> = {
  pending_review: "Waiting for a moderator. Only you can see this for now.",
  flagged: "Hidden after reports while a moderator reviews it.",
  removed: "Removed by a moderator.",
};

/** Public shape of a post or reply: no email, no internal risk flags unless a moderator asks. */
export function serializeAuthored<
  T extends {
    status: string;
    user_id: number;
    author: { full_name: string; email: string } | null;
    risk_flags?: unknown;
    moderation_note?: string | null;
  }
>(item: T, opts: { viewerId: number | null; isModerator: boolean }) {
  const { author, risk_flags, moderation_note, ...rest } = item;
  return {
    ...rest,
    author_name: authorDisplay(author, TEAM_EMAIL),
    is_team: author?.email === TEAM_EMAIL,
    is_own: opts.viewerId === item.user_id,
    status_note: item.status === "approved" ? null : STATUS_NOTES[item.status] ?? null,
    ...(opts.isModerator ? { risk_flags: risk_flags ?? null, moderation_note: moderation_note ?? null } : {}),
  };
}
