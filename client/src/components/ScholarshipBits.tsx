import type { Scholarship, ScholarshipMatch } from "../api/client";

export function formatDate(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** Open / upcoming / closed, with colour-coded urgency for the deadline. */
export function DeadlineBadge({ s }: { s: Pick<Scholarship, "timeline_status" | "days_until_close" | "opening_date"> }) {
  let tone = "bg-slate-100 text-slate-700";
  let text = "Closed";
  if (s.timeline_status === "Upcoming") {
    tone = "bg-sky-50 text-sky-800";
    text = `Opens ${formatDate(s.opening_date)}`;
  } else if (s.timeline_status === "Open" && s.days_until_close != null) {
    const d = s.days_until_close;
    tone = d <= 7 ? "bg-red-50 text-red-700" : d <= 30 ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-800";
    text = d === 0 ? "Closes today" : d === 1 ? "Closes tomorrow" : `Closes in ${d} days`;
  }
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}>{text}</span>;
}

const MATCH_TONE: Record<string, string> = {
  "Strong potential match": "border-emerald-200 bg-emerald-50 text-emerald-900",
  "Possibly eligible: confirm details": "border-sky-200 bg-sky-50 text-sky-900",
  "Requirements not met": "border-red-200 bg-red-50 text-red-900",
  Closed: "border-slate-200 bg-slate-50 text-slate-700",
};

export function MatchLabel({ match }: { match: ScholarshipMatch }) {
  return (
    <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${MATCH_TONE[match.label] ?? MATCH_TONE.Closed}`}>
      {match.label}
    </span>
  );
}

function List({ title, items, icon, tone }: { title: string; items: string[]; icon: string; tone: string }) {
  if (items.length === 0) return null;
  return (
    <div>
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <ul className="mt-2 space-y-2">
        {items.map((t) => (
          <li key={t} className="flex gap-2 text-sm text-slate-700">
            <span className={`mt-0.5 shrink-0 font-bold ${tone}`} aria-hidden="true">{icon}</span>
            <span>{t}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function MatchPanel({ match }: { match: ScholarshipMatch }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6" aria-labelledby="match-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="match-title" className="text-lg font-bold text-slate-900">Your eligibility check</h2>
        <MatchLabel match={match} />
      </div>
      <div className="mt-4 space-y-4">
        <List title="Looks good" items={match.met} icon="✓" tone="text-emerald-600" />
        <List title="Not met" items={match.not_met} icon="✕" tone="text-red-600" />
        <List title="Check before applying" items={match.needs_confirmation} icon="?" tone="text-sky-600" />
      </div>
      <p className="mt-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">{match.disclaimer}</p>
    </section>
  );
}
