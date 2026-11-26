/**
 * Anti-scam screening for community posts and replies (ported from the original app).
 *   block   -> rejected with an explanation (clear scam patterns)
 *   review  -> held for a moderator (links, contact details, promotion)
 *   approve -> published immediately
 * A first line of defence, not a guarantee: reports and moderators back it up.
 */

export type Decision = "approve" | "review" | "block";

export interface ModerationResult {
  decision: Decision;
  flags: string[];
  message: string;
}

// A negation in the few words before a match ("no agent can guarantee admission") means the
// writer is warning about a claim, not making it. Punctuation in between breaks the match, so
// "No problem - 100% guaranteed visa" is still blocked.
const NEGATION_TAIL =
  /(?:\b(?:no|not|never|cannot|can't|cant|won't|wont|doesn't|doesnt|don't|dont|isn't|isnt|nobody|beware|avoid|warning|fake|scam|scammer|scammers|fraud)\b|n't)\s+(?:[\w']+\s+){0,4}$/i;

const OUTCOME = "(?:admission|visa|scholarship|offer|acceptance|approval|selection)";
const GUARANTEE = "(?:100\\s*%|guarantee(?:d|s|ing)?|assured|sure[- ]shot)";

const BLOCK_PATTERNS: Array<[string, RegExp]> = [
  [
    "guaranteed_outcome",
    new RegExp(`(?:${GUARANTEE}[^.\\n]{0,50}\\b${OUTCOME}\\b|\\b${OUTCOME}\\b[^.\\n]{0,40}${GUARANTEE})`, "gi"),
  ],
  [
    "advance_fee",
    /\b(?:advance|upfront|up-front)\s+(?:payment|fees?)\b|\b(?:pay|send|transfer|deposit|wire)\b[^.\n]{0,40}\b(?:fees?|money|amount|charges)\b[^.\n]{0,60}\b(?:secure|reserve|unlock|confirm|guarantee)\b[^.\n]{0,30}\b(?:seat|slot|admission|scholarship|visa|offer)\b/gi,
  ],
  ["untraceable_payment", /\b(?:western\s*union|moneygram|bitcoin|usdt|crypto(?:currency)?|gift\s*cards?)\b/gi],
  [
    "fake_documents",
    /\b(?:fake|forged|forge|bogus|fabricated)\s+(?:documents?|transcripts?|bank\s+statements?|ielts|toefl|certificates?|degrees?|experience|letters?)\b/gi,
  ],
  [
    "document_trading",
    /\b(?:sell|selling|buy|purchase)\b[^.\n]{0,20}\b(?:admission\s+letters?|offer\s+letters?|visas?|degrees?|(?:ielts|toefl)\s+(?:scores?|certificates?|bands?|results?))\b/gi,
  ],
];

const BLOCK_MESSAGES: Record<string, string> = {
  guaranteed_outcome: "Nobody can guarantee admission, a scholarship or a visa, so posts that promise one cannot be published.",
  advance_fee: "Posts asking people to pay upfront fees to secure a seat, scholarship or visa cannot be published.",
  untraceable_payment: "Posts that ask for payments through untraceable channels cannot be published.",
  fake_documents: "Posts that encourage fake or forged documents cannot be published.",
  document_trading: "Posts offering to sell admission letters, visas, degrees or test results cannot be published.",
};

const URL_RE = /(?:https?:\/\/|www\.)[^\s<>"')\]]+/gi;
const BARE_DOMAIN_RE = /\b(?:[a-z0-9-]+\.)+(?:com|net|org|xyz|info|biz|online|site|top|club|link|shop|me|io|co|pk)\b(?:\/\S*)?/gi;
const EMAIL_RE = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
const PHONE_RE = /(?<![\w.])\+?\d[\d\s().-]{7,}\d(?!\w)/g;
const OFF_PLATFORM_RE = /\b(?:whatsapp|telegram|signal|dm\s+me|inbox\s+me|contact\s+me|message\s+me\s+privately)\b/i;
const PROMOTION_RE =
  /\b(?:consultan(?:t|cy|cies)|agent|agency|overseas\s+education)\b[^.\n]{0,40}\b(?:contact|call|visit|apply\s+through|services?|offers?|available)\b/i;
const URGENCY_RE = /\b(?:limited\s+(?:seats|slots|spots)|act\s+now|hurry|last\s+chance)\b/i;

const OFFICIAL_SUFFIXES = [".edu", ".gov", ".edu.cn", ".gov.cn", ".gov.it", ".gov.hu", ".gov.pk", ".edu.pk", ".ac.uk"];
const OFFICIAL_DOMAINS = [
  "daad.de",
  "uni-assist.de",
  "study-in-germany.de",
  "diplo.de",
  "universitaly.it",
  "esteri.it",
  "cimea.it",
  "studyinhungary.hu",
  "stipendiumhungaricum.hu",
  "campuschina.org",
  "visaforchina.cn",
];

export const REVIEW_MESSAGE =
  "Your post was submitted and is waiting for a moderator to review it, because it contains links, contact details or promotional wording. It will appear publicly once approved.";

function negated(text: string, start: number): boolean {
  return NEGATION_TAIL.test(text.slice(Math.max(0, start - 40), start));
}

const GUARANTEE_WORD = new RegExp(GUARANTEE, "i");

/**
 * A claim is negated if a negation comes just before the whole match ("no agent can guarantee
 * admission") or just before the guarantee word inside it ("my admission was not guaranteed").
 */
function claimNegated(text: string, matchStart: number, matched: string): boolean {
  if (negated(text, matchStart)) return true;
  const g = GUARANTEE_WORD.exec(matched);
  return Boolean(g && g.index > 0 && negated(text, matchStart + g.index));
}

export function hostOf(url: string): string {
  try {
    const u = new URL(/^https?:\/\//i.test(url) ? url : `http://${url}`);
    const h = u.hostname.toLowerCase();
    return h.startsWith("www.") ? h.slice(4) : h;
  } catch {
    return "";
  }
}

export function isOfficialHost(host: string, universityHosts: Set<string>): boolean {
  if (!host) return false;
  if (OFFICIAL_SUFFIXES.some((s) => host.endsWith(s))) return true;
  if (OFFICIAL_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`))) return true;
  for (const u of universityHosts) if (host === u || host.endsWith(`.${u}`)) return true;
  return false;
}

/** Screen a post or reply. `universityHosts` are the catalogue universities' website hosts. */
export function screenContent(text: string, universityHosts: Set<string> = new Set()): ModerationResult {
  const t = text ?? "";

  // 1) Clear scam patterns -> block
  const blocked: string[] = [];
  for (const [code, pattern] of BLOCK_PATTERNS) {
    pattern.lastIndex = 0;
    for (const m of t.matchAll(pattern)) {
      if (!claimNegated(t, m.index ?? 0, m[0])) {
        blocked.push(code);
        break;
      }
    }
  }
  if (blocked.length) {
    return { decision: "block", flags: blocked, message: blocked.map((f) => BLOCK_MESSAGES[f]).join(" ") };
  }

  // 2) Things a person should look at -> review
  const review: string[] = [];
  const links = new Set([...t.matchAll(URL_RE)].map((m) => m[0]).concat([...t.matchAll(BARE_DOMAIN_RE)].map((m) => m[0])));
  for (const raw of links) {
    if (!isOfficialHost(hostOf(raw.replace(/[.,;:!?]+$/, "")), universityHosts)) {
      review.push("unofficial_link");
      break;
    }
  }
  if (EMAIL_RE.test(t)) review.push("contact_details");
  else if ([...t.matchAll(PHONE_RE)].some((m) => {
    const digits = m[0].replace(/\D/g, "").length;
    return digits >= 10 && digits <= 15;
  })) review.push("contact_details");
  if (OFF_PLATFORM_RE.test(t)) review.push("off_platform_contact");
  if (PROMOTION_RE.test(t)) review.push("promotion");
  if (URGENCY_RE.test(t)) review.push("urgency_pressure");

  if (review.length) return { decision: "review", flags: review, message: REVIEW_MESSAGE };
  return { decision: "approve", flags: [], message: "" };
}

/** Privacy: show first name and last initial only ("Ali K."). The team account shows its full name. */
export function authorDisplay(user: { full_name: string; email: string } | null, teamEmail: string): string {
  if (!user) return "Former member";
  if (user.email === teamEmail) return user.full_name;
  const parts = (user.full_name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Student";
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}
