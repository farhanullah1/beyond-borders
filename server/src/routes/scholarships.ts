import { Router, type Request, type Response } from "express";
import { prisma } from "../db/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import {
  CATEGORIES,
  DEGREE_LEVELS,
  buildScholarshipWhere,
  evaluateMatch,
  parseScholarshipFilters,
  serializeScholarship,
  startOfToday,
  timelineStatus,
  type MatchProfile,
} from "../services/scholarships.js";

// Module 4: Scholarship Finder.
// Browsing is public. Personal matching and saving use the logged-in student only,
// never a user id sent by the browser (that was a bug in the old app).
export const scholarshipsRouter = Router();

const withEligibility = { eligibility: true } as const;

function sessionUserId(req: Request): number | null {
  return typeof req.session?.userId === "number" ? req.session.userId : null;
}

async function loadProfile(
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

function parseId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

scholarshipsRouter.get("/scholarships", async (req: Request, res: Response) => {
  const filters = parseScholarshipFilters(req.query as Record<string, unknown>);
  const today = startOfToday();
  const items = await prisma.scholarship.findMany({
    where: buildScholarshipWhere(filters, today),
    orderBy: [{ closing_date: "asc" }, { name: "asc" }],
    include: withEligibility,
  });
  res.json({ count: items.length, data: items.map((s) => serializeScholarship(s, today)) });
});

scholarshipsRouter.get("/scholarships/filters", async (_req: Request, res: Response) => {
  const rows = await prisma.scholarship.findMany({
    distinct: ["country"],
    select: { country: true },
    orderBy: { country: "asc" },
  });
  res.json({ countries: rows.map((r) => r.country), degree_levels: DEGREE_LEVELS, categories: CATEGORIES });
});

// Personal matches for the logged-in student, preferred destination first.
scholarshipsRouter.get("/scholarships/matches", requireAuth, async (req: Request, res: Response) => {
  const userId = req.session.userId!;
  const profile = await loadProfile(userId);
  if (!profile) {
    res.status(404).json({ error: "Profile not found. Complete your profile first." });
    return;
  }
  const preferred = profile.preferred_destination?.toLowerCase();

  const today = startOfToday();
  const items = await prisma.scholarship.findMany({
    where: buildScholarshipWhere({ q: "", country: "", degree: "", category: "", includeClosed: false }, today),
    orderBy: [{ closing_date: "asc" }],
    include: withEligibility,
  });

  const results = items
    .map((s) => ({
      ...serializeScholarship(s, today),
      match: evaluateMatch(profile, s.eligibility, timelineStatus(s.opening_date, s.closing_date, today)),
    }))
    .sort((a, b) => {
      const pa = a.country.toLowerCase() === preferred ? 0 : 1;
      const pb = b.country.toLowerCase() === preferred ? 0 : 1;
      return pa - pb || b.match.score - a.match.score;
    });

  res.json({ count: results.length, data: results });
});

scholarshipsRouter.get("/scholarships/saved", requireAuth, async (req: Request, res: Response) => {
  const saved = await prisma.savedScholarship.findMany({
    where: { user_id: req.session.userId! },
    orderBy: { saved_at: "desc" },
    include: { scholarship: { include: withEligibility } },
  });
  const today = startOfToday();
  res.json({
    count: saved.length,
    data: saved.map((row) => ({ ...serializeScholarship(row.scholarship, today), saved_at: row.saved_at })),
  });
});

scholarshipsRouter.get("/scholarships/:id", async (req: Request, res: Response) => {
  const id = parseId(String(req.params.id));
  const s = id ? await prisma.scholarship.findUnique({ where: { id }, include: withEligibility }) : null;
  if (!s) {
    res.status(404).json({ error: "Scholarship not found." });
    return;
  }
  const today = startOfToday();
  const data = serializeScholarship(s, today);
  const userId = sessionUserId(req);

  // Logged-in students get a match based on their own profile; visitors are invited to log in.
  if (!userId) {
    res.json({ data, match: null, saved: false });
    return;
  }
  const [profile, savedRow] = await Promise.all([
    loadProfile(userId),
    prisma.savedScholarship.findUnique({ where: { user_id_scholarship_id: { user_id: userId, scholarship_id: s.id } } }),
  ]);
  const match = profile
    ? evaluateMatch(
        profile,
        s.eligibility,
        data.timeline_status,
        s.verification_status === "Expired opportunity"
      )
    : null;
  res.json({ data, match, saved: Boolean(savedRow) });
});

// Toggle save: POST saves, DELETE removes. Both are idempotent.
scholarshipsRouter.post("/scholarships/:id/save", requireAuth, async (req: Request, res: Response) => {
  const id = parseId(String(req.params.id));
  const exists = id ? await prisma.scholarship.findUnique({ where: { id }, select: { id: true } }) : null;
  if (!exists || !id) {
    res.status(404).json({ error: "Scholarship not found." });
    return;
  }
  const userId = req.session.userId!;
  await prisma.savedScholarship.upsert({
    where: { user_id_scholarship_id: { user_id: userId, scholarship_id: id } },
    create: { user_id: userId, scholarship_id: id },
    update: {},
  });
  res.json({ scholarship_id: id, saved: true });
});

scholarshipsRouter.delete("/scholarships/:id/save", requireAuth, async (req: Request, res: Response) => {
  const id = parseId(String(req.params.id));
  if (!id) {
    res.status(404).json({ error: "Scholarship not found." });
    return;
  }
  await prisma.savedScholarship.deleteMany({ where: { user_id: req.session.userId!, scholarship_id: id } });
  res.json({ scholarship_id: id, saved: false });
});
