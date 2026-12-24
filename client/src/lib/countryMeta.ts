// Small facts about destinations used across the site: a colour for each country (taken from
// its flag, balanced so neighbouring cards differ), flags by name, and short money labels.

const GOLD = "#E3A12F";
const GREEN = "#1F9D6B";
const CORAL = "#DF5443";
const RED = "#D33A2C";
const BLUE = "#1E4FD1";
const NAVY = "#1E3150";
const TEAL = "#12857A";
const SKY = "#1D7BEB";
const ORANGE = "#E8792B";

const TONES: Record<string, string> = {
  DE: GOLD, IT: GREEN, HU: CORAL, CN: RED, US: BLUE, GB: NAVY, CA: RED, AU: TEAL, TR: CORAL,
  KR: SKY, JP: RED, FR: BLUE, NL: ORANGE, SE: GOLD, IE: GREEN, FI: SKY, MY: NAVY,
};
const FALLBACK = [BLUE, CORAL, GOLD, TEAL, NAVY, GREEN, SKY, ORANGE];

/** Colours too deep to see on the dark theme (the dark theme lightens them). */
export const isDeepTone = (tone: string) => tone === NAVY;

/** The colour that stands for a country; countries added later get one from the set. */
export function toneFor(code: string | null | undefined, index = 0): string {
  return (code && TONES[code.toUpperCase()]) || FALLBACK[index % FALLBACK.length];
}

/** Where students start from, marked on the globe. */
export const HOME = { name: "Pakistan", lonlat: [69.4, 30.3] as [number, number] };

// Where to put the pin for big or scattered countries (their middle falls in the sea or far
// from where students go): longitude, latitude.
export const PIN_AT: Record<string, [number, number]> = {
  US: [-98, 39], CN: [104, 34], CA: [-100, 56], FR: [2.4, 46.6], MY: [102, 4.2], NL: [5.3, 52.2], AU: [134, -25],
  GB: [-1.5, 52.6], JP: [138.5, 36], KR: [127.8, 36.4], SE: [15.5, 59.5], FI: [25.5, 62.5], IE: [-8, 53.3],
};

/** Flag emoji by country name, for records (like scholarships) that only store the name. */
export const FLAGS: Record<string, string> = {
  Germany: "🇩🇪", Italy: "🇮🇹", Hungary: "🇭🇺", China: "🇨🇳", "United States": "🇺🇸", "United Kingdom": "🇬🇧",
  Canada: "🇨🇦", Australia: "🇦🇺", "Türkiye": "🇹🇷", "South Korea": "🇰🇷", Japan: "🇯🇵", France: "🇫🇷",
  Netherlands: "🇳🇱", Sweden: "🇸🇪", Ireland: "🇮🇪", Finland: "🇫🇮", Malaysia: "🇲🇾", "Europe (several countries)": "🇪🇺",
};

/** Short money for tight spaces: $19.5k, $52k, Free. */
export function kusd(n: number | null | undefined): string {
  if (n == null) return "?";
  if (n === 0) return "Free";
  return n < 1000 ? `$${n}` : `$${Number((n / 1000).toFixed(n % 1000 ? 1 : 0))}k`;
}

/** "September / October" -> "Sep". */
export const shortMonth = (s?: string | null) => (s ? s.split(/[ /,]/)[0].slice(0, 3) : "Any");
