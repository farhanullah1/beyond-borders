import { z } from "zod";
import { prisma } from "../db/prisma.js";
import { callAiService } from "./aiClient.js";
import { aiHealth, resetAiHealthCache } from "./aiProcess.js";
import { audit } from "./audit.js";
import { CATEGORIES, startOfToday } from "./scholarships.js";
import { fetchPage, isPublicUrl, looksAlive, type PageLink } from "./webPage.js";

/**
 * Automatic scholarship updates.
 *
 * - Closed scholarships leave the site by themselves: every public list only shows
 *   scholarships whose deadline hasn't passed. Each run reports which ones closed.
 * - Next rounds: for closed scholarships the server downloads the official page and the AI
 *   model reads the next round's dates from it. When found, the record gets the new dates
 *   and comes back on the site. Works with any AI key.
 * - Official announcement pages (by default the Higher Education Commission's scholarship
 *   announcements for Pakistani students): the server downloads new announcements and the
 *   AI model reads the scholarship details from them. Works with any AI key.
 * - Web search (Claude, Gemini or Grok keys): the model searches for newly opened scholarships.
 * Every finding is checked here (official page, real future deadline, no duplicate) before
 * it's added, and everything added or changed is marked "Needs rechecking".
 *
 * Runs on a schedule (default every 3 days) or when an admin presses "Check now".
 */

const DAY = 86_400_000;
const SETTINGS_KEY = "scholarship_updates";

export const STORED_LEVELS = ["Bachelor", "Master", "PhD", "Master/PhD", "Bachelor/Master", "All levels"] as const;
const EXTRA_COUNTRIES = ["Europe (several countries)", "Any country"];
// Other names for the same destination.
const COUNTRY_ALIASES: Record<string, string> = {
  uk: "United Kingdom", "great britain": "United Kingdom", britain: "United Kingdom", england: "United Kingdom",
  scotland: "United Kingdom", wales: "United Kingdom", usa: "United States", us: "United States",
  "united states of america": "United States", america: "United States", turkey: "Türkiye", turkiye: "Türkiye",
  korea: "South Korea", "republic of korea": "South Korea", "korea, republic of": "South Korea", holland: "Netherlands",
  "the netherlands": "Netherlands", prc: "China", "people's republic of china": "China", "czech republic": "Czechia",
  uae: "United Arab Emirates", ksa: "Saudi Arabia", "russian federation": "Russia", "viet nam": "Vietnam",
};
// Scholarships can be for countries Beyond Borders doesn't have a guide for yet (HEC lists many).
// Pakistan itself is left out: Beyond Borders is about studying abroad.
const WORLD = ("Afghanistan,Albania,Algeria,Andorra,Angola,Argentina,Armenia,Australia,Austria,Azerbaijan,Bahrain,Bangladesh," +
  "Belarus,Belgium,Bhutan,Bolivia,Bosnia and Herzegovina,Botswana,Brazil,Brunei,Bulgaria,Cambodia,Cameroon,Canada,Chile,China," +
  "Colombia,Costa Rica,Croatia,Cuba,Cyprus,Czechia,Denmark,Ecuador,Egypt,Estonia,Ethiopia,Fiji,Finland,France,Georgia,Germany," +
  "Ghana,Greece,Hong Kong,Hungary,Iceland,India,Indonesia,Iran,Iraq,Ireland,Israel,Italy,Japan,Jordan,Kazakhstan,Kenya,Kosovo," +
  "Kuwait,Kyrgyzstan,Laos,Latvia,Lebanon,Libya,Liechtenstein,Lithuania,Luxembourg,Macau,Malaysia,Maldives,Malta,Mauritius,Mexico," +
  "Moldova,Monaco,Mongolia,Montenegro,Morocco,Mozambique,Myanmar,Namibia,Nepal,Netherlands,New Zealand,Nigeria,North Macedonia," +
  "Norway,Oman,Palestine,Panama,Peru,Philippines,Poland,Portugal,Qatar,Romania,Russia,Rwanda,Saudi Arabia,Senegal,Serbia," +
  "Singapore,Slovakia,Slovenia,South Africa,South Korea,Spain,Sri Lanka,Sudan,Sweden,Switzerland,Syria,Taiwan,Tajikistan,Tanzania," +
  "Thailand,Tunisia,Türkiye,Turkmenistan,Uganda,Ukraine,United Arab Emirates,United Kingdom,United States,Uruguay,Uzbekistan," +
  "Venezuela,Vietnam,Yemen,Zambia,Zimbabwe").split(",");

/** The destination's name as Beyond Borders writes it, or null if it isn't a country. */
export function pickCountry(raw: unknown, platform: string[]): string | null {
  const k = String(raw ?? "").trim().replace(/\s+/g, " ").toLowerCase();
  if (!k) return null;
  const named = COUNTRY_ALIASES[k] ?? k;
  return [...platform, ...EXTRA_COUNTRIES, ...WORLD].find((c) => c.toLowerCase() === named.toLowerCase()) ?? null;
}

// Listing sites, news and social media: useful for finding scholarships, but never the official page.
const NOT_OFFICIAL = [
  "scholarshipsads.com", "opportunitiescorners.com", "opportunitiescorners.info", "scholars4dev.com", "opportunitydesk.org",
  "youthop.com", "afterschoolafrica.com", "wemakescholars.com", "scholarship-positions.com", "scholarshiproar.com",
  "buddy4study.com", "studyportals.com", "mastersportal.com", "phdportal.com", "bachelorsportal.com", "scholarshipportal.com",
  "greatyop.com", "scholarshipscorner.website", "scholarshipdb.net", "scholarships.com", "fastweb.com",
  "internationalscholarships.com", "iefa.org", "topuniversities.com", "shiksha.com", "leverageedu.com", "yocket.com",
  "medium.com", "facebook.com", "linkedin.com", "youtube.com", "wikipedia.org", "reddit.com", "quora.com", "x.com",
  "twitter.com", "instagram.com", "dawn.com", "tribune.com.pk", "thenews.com.pk", "blogspot.com", "wordpress.com",
];

// Official kinds of site: governments, universities, the EU and UN, and well-known funders.
const OFFICIAL_SUFFIXES = [
  /\.gov$/, /\.gov\.[a-z]{2}$/, /\.go\.[a-z]{2}$/, /\.gouv\.[a-z]{2}$/, /\.gob\.[a-z]{2}$/, /\.govt\.[a-z]{2}$/,
  /(^|\.)gc\.ca$/, /(^|\.)canada\.ca$/, /\.edu$/, /\.edu\.[a-z]{2}$/, /\.ac\.[a-z]{2}$/, /(^|\.)europa\.eu$/, /\.int$/,
];
const KNOWN_FUNDERS = [
  "daad.de", "chevening.org", "usefpakistan.org", "fulbrightonline.org", "stipendiumhungaricum.hu", "tempus.hu", "campusfrance.org",
  "si.se", "studyinsweden.se", "nuffic.nl", "studyinnl.org", "britishcouncil.org", "campuschina.org", "studyinfinland.fi", "oph.fi",
  "studyinireland.ie", "hea.ie", "educanada.ca", "akdn.org", "gatescambridge.org", "mastercardfdn.org", "opensocietyfoundations.org",
  "studyinkorea.go.kr", "jasso.go.jp", "studyinjapan.go.jp", "turkiyeburslari.gov.tr", "hec.gov.pk", "kaist.ac.kr", "erasmus-plus.ec.europa.eu",
  "studyinaustralia.gov.au", "australiaawards.gov.au", "studyineurope.eu", "studyingermany.de", "study-in-germany.de", "studyinitaly.it",
];

/** True for government, university and known funder sites, or a site Beyond Borders already links to. */
export function isOfficialSite(host: string, knownHosts: Set<string> = new Set()): boolean {
  if (OFFICIAL_SUFFIXES.some((re) => re.test(host))) return true;
  return [...KNOWN_FUNDERS, ...knownHosts].some((d) => host === d || host.endsWith(`.${d}`));
}

// ------------------------------------------------------------------ settings

export const settingsSchema = z
  .object({
    enabled: z.boolean(),
    every_days: z.union([z.literal(1), z.literal(3), z.literal(7), z.literal(14)]),
    publish: z.enum(["direct", "review"]),
    max_new: z.number().int().min(1).max(8),
    check_next_rounds: z.boolean(),
    // Official pages that announce scholarships; new announcements on them are read each check.
    watch_pages: z.array(z.string().trim().url().max(500).refine(isPublicUrl, "Use a public https web address")).max(10),
  })
  .strict();
export type UpdateSettings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: UpdateSettings = {
  enabled: true,
  every_days: 3,
  publish: "direct",
  max_new: 5,
  check_next_rounds: true,
  watch_pages: ["https://www.hec.gov.pk/english/HECAnnouncements/Pages/Announcements.aspx"],
};

export async function getUpdateSettings(): Promise<UpdateSettings> {
  const row = await prisma.appSetting.findUnique({ where: { key: SETTINGS_KEY } });
  const saved = settingsSchema.partial().safeParse(row?.value ?? {});
  return { ...DEFAULT_SETTINGS, ...(saved.success ? saved.data : {}) };
}

export async function saveUpdateSettings(value: UpdateSettings): Promise<void> {
  await prisma.appSetting.upsert({
    where: { key: SETTINGS_KEY },
    create: { key: SETTINGS_KEY, value },
    update: { value },
  });
}

// ------------------------------------------------------------------ checking findings

export interface Candidate {
  name: string;
  country: string;
  university_name?: string | null;
  funding_organization: string;
  degree_level: string;
  scholarship_category: string;
  financial_coverage_summary: string;
  monthly_stipend?: string | null;
  tuition_fee_coverage?: string | null;
  accommodation_support?: string | null;
  travel_allowance?: string | null;
  opening_date?: string | null;
  closing_date: string;
  required_documents?: string[];
  application_procedure: string;
  official_application_url: string;
  eligibility?: {
    eligible_nationalities?: string[];
    min_cgpa?: number | null;
    eligible_fields?: string[];
    english_requirement_type?: string | null;
    min_ielts_score?: number | null;
    min_toefl_score?: number | null;
    requires_professor_acceptance?: boolean;
    additional_notes?: string | null;
  };
}

export interface Page {
  url: string;
  title: string;
}

/** "Chevening Scholarships 2027/28" and "The Chevening Scholarship" both become "chevening". */
export function nameKey(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\b(19|20)\d\d(\s*[/-]\s*\d{2,4})?\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((w) => w && !["the", "a", "an", "of", "for", "in", "and", "scholarship", "scholarships", "programme", "program", "award", "awards"].includes(w))
    .join(" ");
}

export function hostOf(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return u.hostname.toLowerCase().replace(/^www\d?\./, "");
  } catch {
    return null;
  }
}

const sameSite = (a: string, b: string) => a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`);

export function isListingSite(host: string): boolean {
  return NOT_OFFICIAL.some((d) => host === d || host.endsWith(`.${d}`));
}

/** True if Claude actually opened or found a page on this site during its research. */
export function wasSeen(url: string, pages: Page[]): boolean {
  const host = hostOf(url);
  if (!host) return false;
  return pages.some((p) => {
    const h = hostOf(p.url);
    return Boolean(h) && sameSite(host, h!);
  });
}

function isoDay(value: unknown): Date | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value ? null : d;
}

const text = (v: unknown, max: number): string | null => {
  if (typeof v !== "string") return null;
  const t = v.replace(/\s+/g, " ").trim();
  return t ? (t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t) : null;
};
const list = (v: unknown, maxItems: number, maxLen: number): string[] =>
  Array.isArray(v) ? v.map((x) => text(x, maxLen)).filter((x): x is string => Boolean(x)).slice(0, maxItems) : [];
const between = (v: unknown, lo: number, hi: number): number | null =>
  typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : null;

function pickLevel(raw: string): string | null {
  const k = raw.toLowerCase().replace(/[^a-z/]/g, "");
  const map: Record<string, string> = {
    bachelor: "Bachelor", bachelors: "Bachelor", undergraduate: "Bachelor",
    master: "Master", masters: "Master", postgraduate: "Master",
    phd: "PhD", doctorate: "PhD", doctoral: "PhD",
    "master/phd": "Master/PhD", "masters/phd": "Master/PhD",
    "bachelor/master": "Bachelor/Master", "bachelors/masters": "Bachelor/Master",
    alllevels: "All levels", all: "All levels",
  };
  return map[k] ?? null;
}

function pickCategory(raw: string): string | null {
  const exact = CATEGORIES.find((c) => c.toLowerCase() === raw.trim().toLowerCase());
  if (exact) return exact;
  const r = raw.toLowerCase();
  if (r.includes("fully")) return "Fully funded";
  if (r.includes("partial")) return "Partially funded";
  if (r.includes("government")) return "Government-funded";
  if (r.includes("university")) return "University-funded";
  if (r.includes("research")) return "Research-based";
  if (r.includes("need")) return "Need-based";
  if (r.includes("merit")) return "Merit-based";
  return null;
}

export interface Existing {
  names: string[];
  urls: string[];
}

export type Checked =
  | { ok: true; data: Record<string, unknown>; label: string; held: string | null }
  | { ok: false; name: string; reason: string };

/** Checks one finding from the web research and turns it into a database record. */
export function checkCandidate(
  c: Candidate,
  ctx: { today: Date; countries: string[]; pages: Page[]; existing: Existing; publish: boolean; now: Date; knownHosts?: Set<string> }
): Checked {
  const name = text(c.name, 250);
  if (!name || name.length < 4) return { ok: false, name: String(c.name ?? "?"), reason: "no proper name" };
  const fail = (reason: string): Checked => ({ ok: false, name, reason });

  const country = pickCountry(c.country, ctx.countries);
  if (!country) return fail(`"${c.country}" isn't a study-abroad destination`);
  const level = pickLevel(String(c.degree_level ?? ""));
  if (!level) return fail(`unclear degree level "${c.degree_level}"`);
  const category = pickCategory(String(c.scholarship_category ?? ""));
  if (!category) return fail(`unclear category "${c.scholarship_category}"`);

  const closing = isoDay(c.closing_date);
  if (!closing) return fail("no clear deadline");
  if (closing.getTime() < ctx.today.getTime()) return fail("its deadline has already passed");
  if (closing.getTime() > ctx.today.getTime() + 450 * DAY) return fail("its deadline is more than a year away");
  const opening = c.opening_date ? isoDay(c.opening_date) : null;
  if (c.opening_date && !opening) return fail("unclear opening date");
  if (opening && opening.getTime() > closing.getTime()) return fail("it opens after it closes");

  const url = text(c.official_application_url, 600);
  const host = url ? hostOf(url) : null;
  if (!url || !host) return fail("no official link");
  if (isListingSite(host)) return fail(`${host} is a listing or news site, not the official page`);
  if (!wasSeen(url, ctx.pages)) return fail(`the link (${host}) wasn't among the pages Claude read`);

  const key = nameKey(name);
  const clash = ctx.existing.names.some((n) => {
    const k = nameKey(n);
    return k === key || (Math.min(k.length, key.length) >= 8 && (k.includes(key) || key.includes(k)));
  });
  const page = url.split(/[?#]/)[0].replace(/\/$/, "").toLowerCase();
  if (clash || ctx.existing.urls.some((u) => u.split(/[?#]/)[0].replace(/\/$/, "").toLowerCase() === page)) {
    return fail("already on Beyond Borders");
  }

  const funder = text(c.funding_organization, 250);
  const coverage = text(c.financial_coverage_summary, 1500);
  const procedure = text(c.application_procedure, 3000);
  if (!funder || !coverage || !procedure) return fail("missing who funds it, what it covers or how to apply");

  const e = c.eligibility ?? {};
  const review = new Date(ctx.today.getTime() + 30 * DAY);
  // Scam scholarship sites exist: a finding from a site that isn't clearly official waits for an admin.
  const held = ctx.publish && !isOfficialSite(host, ctx.knownHosts) ? `${host} isn't a site Beyond Borders knows yet` : null;
  return {
    ok: true,
    label: `${name} (${country})`,
    held,
    data: {
      name,
      country,
      university_name: text(c.university_name, 250),
      funding_organization: funder,
      degree_level: level,
      scholarship_category: category,
      financial_coverage_summary: coverage,
      monthly_stipend: text(c.monthly_stipend, 120),
      tuition_fee_coverage: text(c.tuition_fee_coverage, 120),
      accommodation_support: text(c.accommodation_support, 120),
      travel_allowance: text(c.travel_allowance, 120),
      opening_date: opening ?? (ctx.today.getTime() < closing.getTime() ? ctx.today : closing),
      closing_date: closing,
      required_documents: list(c.required_documents, 15, 200),
      application_procedure: procedure,
      official_application_url: url,
      verification_status: "Needs rechecking",
      last_verified_at: null,
      next_review_date: review,
      is_published: ctx.publish && !held,
      source: "auto",
      found_at: ctx.now,
      source_page: url,
      eligibility: {
        create: {
          eligible_nationalities: list(e.eligible_nationalities, 20, 80),
          min_cgpa: between(e.min_cgpa, 0, 4),
          eligible_fields: list(e.eligible_fields, 20, 120),
          english_requirement_type: text(e.english_requirement_type, 100),
          min_ielts_score: between(e.min_ielts_score, 0, 9),
          min_toefl_score: (() => {
            const t = between(e.min_toefl_score, 0, 120);
            return t == null ? null : Math.round(t);
          })(),
          requires_professor_acceptance: e.requires_professor_acceptance === true,
          additional_notes: text(e.additional_notes, 2000),
        },
      },
    },
  };
}

export interface RoundUpdate {
  id: number;
  found?: boolean;
  opening_date?: string | null;
  closing_date?: string | null;
  source_url?: string | null;
  note?: string | null;
}

/** Checks Claude's answer about a scholarship's next round. Returns the new dates, or why not. */
export function checkNextRound(
  u: RoundUpdate,
  current: { official_application_url: string; closing_date: Date },
  pages: Page[],
  today: Date,
  knownHosts: Set<string> = new Set()
): { ok: true; opening: Date; closing: Date; source: string } | { ok: false; reason: string } {
  if (!u.found) return { ok: false, reason: text(u.note, 200) ?? "next round not announced yet" };
  const closing = isoDay(u.closing_date);
  if (!closing || closing.getTime() <= today.getTime()) return { ok: false, reason: "no future deadline" };
  if (closing.getTime() <= current.closing_date.getTime()) return { ok: false, reason: "not a newer round" };
  if (closing.getTime() > today.getTime() + 500 * DAY) return { ok: false, reason: "deadline too far away" };
  const opening = u.opening_date ? isoDay(u.opening_date) : null;
  if (u.opening_date && !opening) return { ok: false, reason: "unclear opening date" };
  if (opening && opening.getTime() > closing.getTime()) return { ok: false, reason: "opens after it closes" };
  const source = text(u.source_url, 600) ?? current.official_application_url;
  const host = hostOf(source);
  const officialHost = hostOf(current.official_application_url);
  if (!host || isListingSite(host)) return { ok: false, reason: "not from the official page" };
  if (!(officialHost && sameSite(host, officialHost))) {
    if (!wasSeen(source, pages)) return { ok: false, reason: "source page wasn't among the pages Claude read" };
    if (!isOfficialSite(host, knownHosts)) return { ok: false, reason: `${host} isn't the scholarship's official site` };
  }
  return { ok: true, opening: opening ?? today, closing, source };
}

// ------------------------------------------------------------------ one run

const fmt = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const iso = (d: Date) => d.toISOString().slice(0, 10);

interface DiscoverReply {
  candidates: Candidate[];
  pages: Page[];
  rejected: number;
  model: string | null;
}
interface NextRoundReply {
  updates: RoundUpdate[];
  pages: Page[];
  model: string | null;
}
interface ExtractReply {
  candidates: Candidate[];
  rejected: number;
  model: string | null;
}

export interface RunResult {
  id: number | null;
  status: "done" | "skipped" | "failed" | "busy";
  added: number;
  redated: number;
  closed: number;
  notes: string[];
  error: string | null;
}

// Announcement links worth reading: scholarship offers, not results or test notices.
const OFFER_WORDS = /(scholarship|fellowship|award|grant|funded|study in|programme|program)/i;
const NOT_OFFER_WORDS = /(result|answer key|merit list|interview|shortlist|selected candidates|test schedule|admit card|nomination status|archive|inactive|content weightage|roll number|tender|job|vacanc)/i;

export function offerLinks(links: PageLink[], watchUrl: string): PageLink[] {
  const watchHost = hostOf(watchUrl);
  return links.filter((l) => {
    const h = hostOf(l.url);
    return Boolean(h && watchHost && sameSite(h, watchHost)) && l.url !== watchUrl && l.text.length >= 12
      && OFFER_WORDS.test(l.text) && !NOT_OFFER_WORDS.test(l.text);
  });
}

let busy = false;

const pause = (ms: number) => (process.env.NODE_ENV === "test" ? Promise.resolve() : new Promise((r) => setTimeout(r, ms)));

/** Hosts of the official links already on Beyond Borders. */
async function officialHostsInUse(): Promise<Set<string>> {
  const hosts = new Set<string>();
  const add = (url: string | null | undefined) => {
    const h = url ? hostOf(url) : null;
    if (h && !isListingSite(h)) hosts.add(h);
  };
  try {
    const [unis, schs, countries, visas] = await Promise.all([
      prisma.university.findMany({ select: { official_website: true } }),
      prisma.scholarship.findMany({ where: { source: { not: "auto" } }, select: { official_application_url: true } }),
      prisma.country.findMany({ select: { official_source_url: true } }),
      prisma.visaGuide.findMany({ select: { official_source_url: true } }),
    ]);
    unis.forEach((u) => add(u.official_website));
    schs.forEach((x) => add(x.official_application_url));
    countries.forEach((c) => add(c.official_source_url));
    visas.forEach((v) => add(v.official_source_url));
  } catch (err) {
    console.error("[scholarship updates] couldn't read known sites:", (err as Error).message);
  }
  return hosts;
}

const WATCH_SEEN_KEY = "scholarship_watch_seen";

async function readSeenLinks(): Promise<string[]> {
  const row = await prisma.appSetting.findUnique({ where: { key: WATCH_SEEN_KEY } });
  return Array.isArray(row?.value) ? (row!.value as unknown[]).filter((x): x is string => typeof x === "string") : [];
}

async function saveSeenLinks(links: string[]): Promise<void> {
  const value = links.slice(-1000);
  await prisma.appSetting.upsert({ where: { key: WATCH_SEEN_KEY }, create: { key: WATCH_SEEN_KEY, value }, update: { value } });
}

export function isRunning(): boolean {
  return busy;
}

export async function runScholarshipUpdates(trigger: "schedule" | "admin", now: Date = new Date()): Promise<RunResult> {
  if (busy) return { id: null, status: "busy", added: 0, redated: 0, closed: 0, notes: [], error: "A check is already running." };
  busy = true;
  const notes: string[] = [];
  let added = 0;
  let redated = 0;
  let closed = 0;
  let runId: number | null = null;
  try {
    const settings = await getUpdateSettings();
    const today = startOfToday(now);
    const previous = await prisma.scholarshipUpdateRun.findFirst({ orderBy: { started_at: "desc" } });
    const run = await prisma.scholarshipUpdateRun.create({ data: { trigger, status: "running" } });
    runId = run.id;

    // 1. Scholarships whose deadline passed since the last check: already gone from the site.
    const since = previous ? startOfToday(previous.started_at) : new Date(today.getTime() - 30 * DAY);
    const justClosed = await prisma.scholarship.findMany({
      where: { is_published: true, closing_date: { lt: today, gte: since } },
      select: { name: true, closing_date: true },
      orderBy: { closing_date: "asc" },
      take: 50,
    });
    closed = justClosed.length;
    for (const s of justClosed.slice(0, 10)) notes.push(`Closed and taken off the site: ${s.name} (deadline ${fmt(s.closing_date)})`);

    // 2. Everything else needs an AI model.
    resetAiHealthCache();
    const health = await aiHealth();
    if (!health.ai_enabled) {
      const error = "Finding new scholarships and next rounds needs an AI key on Render: GEMINI_API_KEY (free), ANTHROPIC_API_KEY or XAI_API_KEY.";
      await prisma.scholarshipUpdateRun.update({
        where: { id: run.id },
        data: { status: "skipped", finished_at: new Date(), closed, notes, error },
      });
      return { id: run.id, status: "skipped", added, redated, closed, notes, error };
    }

    // Sites Beyond Borders already links to count as official (universities, embassies, funders).
    const knownHosts = await officialHostsInUse();
    const [countries, existing] = await Promise.all([
      prisma.country.findMany({ where: { is_active: true }, select: { name: true }, orderBy: { display_order: "asc" } }),
      prisma.scholarship.findMany({ select: { name: true, official_application_url: true } }),
    ]);
    const platform = countries.map((c) => c.name);
    const known: Existing = { names: existing.map((s) => s.name), urls: existing.map((s) => s.official_application_url) };
    const publishDirect = settings.publish === "direct";

    const save = async (c: Candidate, pages: Page[], checkLink: boolean) => {
      const checked = checkCandidate(c, { today, now, countries: platform, pages, existing: known, publish: publishDirect, knownHosts });
      if (!checked.ok) {
        notes.push(`Skipped: ${checked.name} (${checked.reason})`);
        return;
      }
      const url = String(checked.data.official_application_url);
      if (checkLink && !(await looksAlive(url))) {
        notes.push(`Skipped: ${checked.label} (its official link doesn't open: ${hostOf(url)})`);
        return;
      }
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const created = await prisma.scholarship.create({ data: checked.data as any });
        added++;
        known.names.push(String(checked.data.name));
        known.urls.push(url);
        const wait = !publishDirect ? " (waiting for your review)" : checked.held ? ` (waiting for your review: ${checked.held})` : "";
        notes.push(`Added: ${checked.label}, closes ${fmt(checked.data.closing_date as Date)}${wait} [#${created.id}]`);
      } catch (err) {
        notes.push(`Skipped: ${checked.label} (couldn't save: ${(err as { code?: string }).code ?? "error"})`);
      }
    };

    // 3. Next rounds for closed scholarships, read from their official pages (most recently closed first).
    if (settings.check_next_rounds) {
      const due = await prisma.scholarship.findMany({
        where: {
          closing_date: { lt: today },
          OR: [{ next_round_checked_at: null }, { next_round_checked_at: { lt: new Date(now.getTime() - 14 * DAY) } }],
        },
        orderBy: { closing_date: "desc" },
        take: 5,
        select: { id: true, name: true, country: true, official_application_url: true, opening_date: true, closing_date: true },
      });
      if (due.length) {
        const pagesText = await Promise.all(due.map((s) => fetchPage(s.official_application_url)));
        const reply = await callAiService<NextRoundReply>(
          "/scholarships/next-round",
          {
            today: iso(today),
            items: due.map((s, i) => ({
              id: s.id,
              name: s.name,
              country: s.country,
              official_url: s.official_application_url,
              opening_date: iso(s.opening_date),
              closing_date: iso(s.closing_date),
              page_text: pagesText[i].ok ? pagesText[i].text.slice(0, 12_000) : "",
            })),
          },
          300_000
        );
        for (const s of due) {
          const u = reply?.updates.find((x) => x.id === s.id);
          const checked = u ? checkNextRound(u, s, reply?.pages ?? [], today, knownHosts) : null;
          if (checked?.ok) {
            await prisma.scholarship.update({
              where: { id: s.id },
              data: {
                opening_date: checked.opening,
                closing_date: checked.closing,
                verification_status: "Needs rechecking",
                last_verified_at: null,
                next_review_date: new Date(today.getTime() + 30 * DAY),
                source_page: checked.source,
                next_round_checked_at: now,
              },
            });
            redated++;
            notes.push(`New round: ${s.name}, ${fmt(checked.opening)} to ${fmt(checked.closing)}`);
          } else if (reply) {
            await prisma.scholarship.update({ where: { id: s.id }, data: { next_round_checked_at: now } });
          }
        }
        if (!reply) notes.push("Couldn't check next rounds this time (the AI model didn't answer).");
      }
    }

    // 4. New announcements on the official pages being watched (for example HEC's).
    if (settings.watch_pages.length) {
      const seenLinks = await readSeenLinks();
      const seenSet = new Set([...seenLinks, ...known.urls]);
      const fresh: PageLink[] = [];
      for (const watch of settings.watch_pages.slice(0, 10)) {
        const page = await fetchPage(watch);
        if (!page.ok) {
          notes.push(`Couldn't open ${hostOf(watch) ?? watch} (${page.error ?? `error ${page.status}`}); it will be tried again next time.`);
          continue;
        }
        for (const link of offerLinks(page.links, page.url)) {
          if (!seenSet.has(link.url) && !fresh.some((f) => f.url === link.url)) fresh.push(link);
        }
      }
      const batch = fresh.slice(0, 6);
      const done: string[] = [];
      for (let i = 0; i < batch.length; i += 2) {
        if (i > 0) await pause(10_000); // free AI plans allow only a few requests a minute
        const group = batch.slice(i, i + 2);
        const fetched = await Promise.all(group.map((l) => fetchPage(l.url)));
        // Pages that opened but say almost nothing won't get better: don't read them again.
        group.forEach((l, j) => {
          if (fetched[j].ok && fetched[j].text.length <= 200) done.push(l.url);
        });
        const opened = fetched.filter((p) => p.ok && p.text.length > 200);
        if (!opened.length) continue;
        const reply = await callAiService<ExtractReply>(
          "/scholarships/extract",
          {
            today: iso(today),
            pages: opened.map((p) => ({
              url: p.url,
              title: p.title,
              text: p.text.slice(0, 6000),
              links: p.links.filter((l) => l.text).slice(0, 40),
            })),
            degree_levels: STORED_LEVELS,
            categories: CATEGORIES,
            existing: known.names,
          },
          180_000
        );
        if (!reply) {
          notes.push("Couldn't read some announcements this time (the AI model didn't answer). They'll be read next time.");
          continue;
        }
        group.forEach((l, j) => {
          if (fetched[j].ok) done.push(l.url);
        });
        const pagesRead: Page[] = opened.flatMap((p) => [{ url: p.url, title: p.title }, ...p.links.map((l) => ({ url: l.url, title: l.text }))]);
        for (const c of reply.candidates) await save(c, pagesRead, false);
      }
      if (done.length) {
        notes.push(`Read ${done.length} new announcement${done.length === 1 ? "" : "s"} on the official pages you watch.`);
        await saveSeenLinks([...seenLinks, ...done]);
      }
    }

    // 5. Newly opened scholarships found with web search (Claude, Gemini or Grok).
    if (health.web_search) {
      const found = await callAiService<DiscoverReply>(
        "/scholarships/discover",
        {
          today: iso(today),
          countries: platform,
          existing: known.names,
          degree_levels: STORED_LEVELS,
          categories: CATEGORIES,
          max_new: settings.max_new,
        },
        300_000
      );
      if (!found) {
        notes.push("Couldn't search the web this time (the AI model didn't answer). It will try again next run.");
      } else {
        for (const c of found.candidates.slice(0, settings.max_new)) await save(c, found.pages, true);
        if (!found.candidates.length) notes.push("Web search found no new scholarships this time.");
      }
    } else {
      notes.push(`${health.provider ?? "This AI model"} can't search the web, so new scholarships come only from the official pages you watch.`);
    }

    await prisma.scholarshipUpdateRun.update({
      where: { id: run.id },
      data: { status: "done", finished_at: new Date(), added, redated, closed, notes },
    });
    if (added || redated) {
      await audit(null, {
        action: "content.created",
        actorEmail: "automatic-updates",
        targetType: "scholarships",
        targetId: run.id,
        details: { added, redated, closed, trigger },
      });
    }
    return { id: run.id, status: "done", added, redated, closed, notes, error: null };
  } catch (err) {
    const error = `The check stopped: ${(err as Error).message?.slice(0, 300) ?? "unknown error"}`;
    console.error("[scholarship updates]", err);
    if (runId) {
      await prisma.scholarshipUpdateRun
        .update({ where: { id: runId }, data: { status: "failed", finished_at: new Date(), added, redated, closed, notes, error } })
        .catch(() => undefined);
    }
    return { id: runId, status: "failed", added, redated, closed, notes, error };
  } finally {
    busy = false;
  }
}

// ------------------------------------------------------------------ schedule

/** The most recent run, for the admin overview (null if none yet or the table isn't there). */
export async function latestUpdateRun() {
  try {
    return await prisma.scholarshipUpdateRun.findFirst({ orderBy: { started_at: "desc" } });
  } catch {
    return null;
  }
}

/** When the next automatic run is due (null if switched off). */
export async function nextRunAt(now: Date = new Date()): Promise<Date | null> {
  const settings = await getUpdateSettings();
  if (!settings.enabled) return null;
  const last = await prisma.scholarshipUpdateRun.findFirst({ orderBy: { started_at: "desc" } });
  if (!last) return now;
  // After a full run wait the chosen number of days; after a skipped or failed one, retry next day.
  const wait = last.status === "done" ? settings.every_days * DAY : DAY;
  return new Date(last.started_at.getTime() + wait);
}

let timer: ReturnType<typeof setInterval> | null = null;

export function startScholarshipUpdates(): void {
  if (timer || process.env.NODE_ENV === "test" || process.env.SCHOLARSHIP_UPDATES === "off") return;
  const tick = async () => {
    try {
      const due = await nextRunAt();
      if (due && due.getTime() <= Date.now() + 30 * 60_000) {
        const r = await runScholarshipUpdates("schedule");
        console.log(`[scholarship updates] ${r.status}: ${r.added} added, ${r.redated} new rounds, ${r.closed} closed`);
      }
    } catch (err) {
      console.error("[scholarship updates] schedule check failed:", (err as Error).message);
    }
  };
  // The free Render plan sleeps when idle, so check soon after every start and then every 3 hours.
  setTimeout(tick, 4 * 60_000).unref();
  timer = setInterval(tick, 3 * 60 * 60_000);
  timer.unref();
}
