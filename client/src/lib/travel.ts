// Travel details used for the boarding-pass look: the main airport for each destination and a
// colour for its ticket stub (taken from the flag, balanced so neighbouring cards differ).

export const ORIGIN = { code: "ISB", city: "Islamabad", country: "Pakistan", lonlat: [73.05, 33.68] as [number, number] };

export interface Airport {
  code: string;
  city: string;
  accent: string; // stub colour
  ink: string; // text colour on the stub
}

const GOLD = { accent: "#E9A23B", ink: "#3B2706" };
const GREEN = { accent: "#1F9D6B", ink: "#FFFFFF" };
const CORAL = { accent: "#E5533D", ink: "#FFFFFF" };
const RED = { accent: "#D33A2C", ink: "#FFFFFF" };
const BLUE = { accent: "#1E4FD1", ink: "#FFFFFF" };
const NAVY = { accent: "#0F2742", ink: "#FFFFFF" };
const TEAL = { accent: "#12857A", ink: "#FFFFFF" };
const SKY = { accent: "#2D8CF0", ink: "#FFFFFF" };
const ORANGE = { accent: "#F07F2B", ink: "#FFFFFF" };

export const AIRPORTS: Record<string, Airport> = {
  DE: { code: "FRA", city: "Frankfurt", ...GOLD },
  IT: { code: "FCO", city: "Rome", ...GREEN },
  HU: { code: "BUD", city: "Budapest", ...CORAL },
  CN: { code: "PEK", city: "Beijing", ...RED },
  US: { code: "JFK", city: "New York", ...BLUE },
  GB: { code: "LHR", city: "London", ...NAVY },
  CA: { code: "YYZ", city: "Toronto", ...RED },
  AU: { code: "SYD", city: "Sydney", ...TEAL },
  TR: { code: "IST", city: "Istanbul", ...CORAL },
  KR: { code: "ICN", city: "Seoul", ...SKY },
  JP: { code: "HND", city: "Tokyo", ...RED },
  FR: { code: "CDG", city: "Paris", ...BLUE },
  NL: { code: "AMS", city: "Amsterdam", ...ORANGE },
  SE: { code: "ARN", city: "Stockholm", ...GOLD },
  IE: { code: "DUB", city: "Dublin", ...GREEN },
  FI: { code: "HEL", city: "Helsinki", ...SKY },
  MY: { code: "KUL", city: "Kuala Lumpur", ...NAVY },
};

const FALLBACK = [BLUE, CORAL, GOLD, TEAL, NAVY, GREEN, SKY, ORANGE];

/** The airport and stub colour for a country; countries added later get a colour from the set. */
export function airportFor(code: string | null | undefined, name = "", index = 0): Airport {
  const known = code ? AIRPORTS[code.toUpperCase()] : undefined;
  if (known) return known;
  const colour = FALLBACK[index % FALLBACK.length];
  return { code: (code || name.slice(0, 3)).toUpperCase(), city: name, ...colour };
}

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
