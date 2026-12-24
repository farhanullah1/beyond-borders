/**
 * Downloads public web pages for the automatic scholarship updates and turns them into plain
 * text and links for the AI model. Only public http(s) sites are fetched: no IP addresses,
 * no local or internal names, and every redirect is checked the same way.
 */

export interface PageLink {
  text: string;
  url: string;
}

export interface FetchedPage {
  ok: boolean;
  status: number;
  /** "timeout" when the site was too slow, "blocked" for an address we don't fetch. */
  error: "timeout" | "network" | "blocked" | null;
  url: string;
  title: string;
  text: string;
  links: PageLink[];
}

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—",
  rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", hellip: "…", euro: "€", pound: "£",
};

function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, e: string) => {
    if (e.startsWith("#")) {
      const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : " ";
    }
    return ENTITIES[e.toLowerCase()] ?? match;
  });
}

/** Readable text from HTML: no scripts or styles, one line per block. */
export function htmlToText(html: string): string {
  return decode(
    html
      .replace(/<(script|style|noscript|svg|template|iframe|head)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(br|hr)\b[^>]*>/gi, "\n")
      .replace(/<\/(p|div|li|tr|h[1-6]|section|article|td|th|ul|ol|table|header|footer|nav)>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/[ \t\f\v\r\u00a0]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

export function pageTitle(html: string): string {
  const m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  return m ? decode(m[1]).replace(/\s+/g, " ").trim().slice(0, 200) : "";
}

/** Every http(s) link on the page, with its text, made absolute. */
export function extractLinks(html: string, base: string, max = 400): PageLink[] {
  const out: PageLink[] = [];
  const seen = new Set<string>();
  const re = /<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) && out.length < max) {
    const href = decode((m[1] ?? m[2] ?? m[3] ?? "").trim());
    if (!href || href.startsWith("#") || /^(javascript|mailto|tel|data):/i.test(href)) continue;
    let abs: string;
    try {
      const u = new URL(href, base);
      u.hash = "";
      abs = u.toString();
    } catch {
      continue;
    }
    if (!/^https?:\/\//i.test(abs) || seen.has(abs)) continue;
    seen.add(abs);
    out.push({ text: htmlToText(m[4]).replace(/\s+/g, " ").slice(0, 200), url: abs });
  }
  return out;
}

/** Public web addresses only: http(s), a domain name (not an IP address), not a local name, normal port. */
export function isPublicUrl(raw: string): boolean {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return false;
  if (u.username || u.password) return false;
  if (u.port && u.port !== "80" && u.port !== "443") return false;
  const host = u.hostname.toLowerCase();
  if (!host.includes(".") || host.startsWith("[") || /^[\d.]+$/.test(host)) return false;
  if (/(^|\.)(localhost|local|internal|intranet|lan|home|corp|onion)$/.test(host)) return false;
  return true;
}

const BROWSER_LIKE = "Mozilla/5.0 (compatible; BeyondBordersBot/1.0; study-abroad scholarship checker)";

/** Downloads one page (following up to 4 checked redirects). Never throws. */
export async function fetchPage(url: string, timeoutMs = 15_000, maxBytes = 1_500_000): Promise<FetchedPage> {
  const empty = (error: FetchedPage["error"], status = 0, at = url): FetchedPage => ({
    ok: false, status, error, url: at, title: "", text: "", links: [],
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let at = url;
    for (let hop = 0; hop < 5; hop++) {
      if (!isPublicUrl(at)) return empty("blocked", 0, at);
      const res = await fetch(at, {
        redirect: "manual",
        signal: controller.signal,
        headers: { "User-Agent": BROWSER_LIKE, Accept: "text/html,application/xhtml+xml,text/plain;q=0.8,*/*;q=0.5" },
      });
      if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
        at = new URL(res.headers.get("location")!, at).toString();
        continue;
      }
      const type = res.headers.get("content-type") ?? "";
      let html = "";
      if (!type || /html|text\/plain|xml/i.test(type)) {
        const buf = await res.arrayBuffer();
        html = new TextDecoder("utf-8").decode(buf.slice(0, maxBytes));
      }
      return {
        ok: res.ok,
        status: res.status,
        error: null,
        url: at,
        title: pageTitle(html),
        text: htmlToText(html).slice(0, 60_000),
        links: extractLinks(html, at),
      };
    }
    return empty("network");
  } catch (err) {
    return empty((err as Error).name === "AbortError" ? "timeout" : "network");
  } finally {
    clearTimeout(timer);
  }
}

/** False only when a page is clearly gone (404/410) or the site doesn't exist. Slow sites count as alive. */
export async function looksAlive(url: string): Promise<boolean> {
  const page = await fetchPage(url, 12_000, 200_000);
  if (page.error === "timeout") return true;
  if (page.error) return false;
  return page.status !== 404 && page.status !== 410;
}
