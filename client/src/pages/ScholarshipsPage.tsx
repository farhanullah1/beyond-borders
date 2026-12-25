import { useEffect, useState, type FormEvent } from "react";
import { Flag } from "../components/ui/Flag";
import { Link, useSearchParams } from "react-router-dom";
import { api, type Scholarship, type ScholarshipMatch, type User } from "../api/client";
import { DeadlineBadge, MatchLabel } from "../components/ScholarshipBits";
import { ProgressRing } from "../components/ui/Motion";
import { FLAGS } from "../lib/countryMeta";
import { VerificationBadge } from "../components/VerificationBadge";
import { PageHeader } from "../components/ui/Heading";

type Row = Scholarship & { match?: ScholarshipMatch };

const selectClass =
  "w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200";

// A colour per kind of funding, used for the card's header band: [background, text].
const CATEGORY_COLOUR: Record<string, [string, string]> = {
  "Fully funded": ["#E3A12F", "#0F2547"],
  "Government-funded": ["#1E4FD1", "#FFFFFF"],
  "University-funded": ["#147A5C", "#FFFFFF"],
  "Partially funded": ["#1764D0", "#FFFFFF"],
  "Need-based": ["#CF3A2C", "#FFFFFF"],
  "Merit-based": ["#A95815", "#FFFFFF"],
  "Research-based": ["#0F2547", "#FFFFFF"],
};
const categoryColour = (c: string) => CATEGORY_COLOUR[c] ?? ["#1E4FD1", "#FFFFFF"];

// Found by the automatic updates in the last three weeks.
const isNew = (s: Scholarship) => s.source === "auto" && Boolean(s.found_at) && Date.now() - new Date(s.found_at!).getTime() < 21 * 86_400_000;

function ScholarshipCard({ s }: { s: Row }) {
  const [bg, ink] = categoryColour(s.scholarship_category);
  return (
    <Link
      to={`/scholarships/${s.id}`}
      className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_12px_24px_-20px_rgba(15,39,66,0.45)] transition hover:-translate-y-0.5 hover:shadow-[0_18px_30px_-20px_rgba(15,39,66,0.5)] focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-100"
    >
      <div className="flex items-center justify-between gap-2 px-5 py-2.5 text-sm font-semibold" style={{ backgroundColor: bg, color: ink }}>
        <span className="truncate">{s.scholarship_category}</span>
        <span className="shrink-0 opacity-90">{s.degree_level}</span>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <DeadlineBadge s={s} />
            {isNew(s) && (
              <span className="rounded-full bg-sky-100 px-2.5 py-1 text-xs font-semibold text-sky-800 dark:bg-sky-900/40 dark:text-sky-200" title="Found on the official website by Beyond Borders' automatic updates">
                New
              </span>
            )}
            {s.match && <MatchLabel match={s.match} />}
          </div>
          {s.match && s.timeline_status !== "Closed" && <ProgressRing value={s.match.score} size={54} stroke={6} sublabel="match" />}
        </div>
        <h2 className="mt-4 text-[17px] font-bold leading-snug text-slate-900">{s.name}</h2>
        <p className="mt-1 text-sm text-slate-600">{s.funding_organization}</p>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
          <Flag emoji={FLAGS[s.country] ?? "🌍"} className="mr-1" /> {s.country}
        </p>
        <div className="flex-1" />
        <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-4">
          <VerificationBadge compact status={s.verification_status} needsReview={s.needs_review} lastVerifiedAt={s.last_verified_at} />
          <span className="inline-flex items-center gap-1 rounded-full bg-avion-600 px-3.5 py-1.5 text-sm font-semibold text-white">View details</span>
        </div>
      </div>
    </Link>
  );
}

export function ScholarshipsPage({ user }: { user: User | null }) {
  const [params, setParams] = useSearchParams();
  const view = user && params.get("view") === "matches" ? "matches" : "browse";
  const [rows, setRows] = useState<Row[]>([]);
  const [filters, setFilters] = useState<{ countries: string[]; degree_levels: string[]; categories: string[] }>({
    countries: [],
    degree_levels: [],
    categories: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState(params.get("q") ?? "");

  const query = {
    q: params.get("q") ?? "",
    country: params.get("country") ?? "",
    degree: params.get("degree") ?? "",
    category: params.get("category") ?? "",
    include_closed: params.get("include_closed") === "true" ? "true" : "",
  };
  const key = params.toString();

  useEffect(() => {
    api.getScholarshipFilters().then(setFilters).catch(() => undefined);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const load = view === "matches" ? api.getScholarshipMatches() : api.listScholarships(query);
    load
      .then((r) => !cancelled && setRows(r.data))
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, view]);

  function update(k: string, v: string) {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  }

  function onSearch(e: FormEvent) {
    e.preventDefault();
    update("q", search.trim());
  }

  const tab = (v: "browse" | "matches", label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={view === v}
      onClick={() => setParams(v === "matches" ? new URLSearchParams({ view: "matches" }) : new URLSearchParams(), { replace: true })}
      className={`relative min-h-[44px] flex-1 px-4 text-sm font-medium sm:flex-none ${
        view === v ? "text-slate-900 after:absolute after:inset-x-3 after:-bottom-px after:h-[3px] after:rounded-t after:bg-indigo-600" : "text-slate-500 hover:text-slate-900"
      }`}
    >
      {label}
    </button>
  );

  const hasFilters = Boolean(query.q || query.country || query.degree || query.category || query.include_closed);

  return (
    <div className="space-y-6">
      <PageHeader tone="gold" icon="wallet" title="Find funding for your studies">
        <p>Open and upcoming scholarships, with deadlines and an eligibility check based on your profile.</p>
      </PageHeader>

      {user ? (
        <div className="flex gap-1 border-b border-slate-200" role="tablist" aria-label="Scholarship view">
          {tab("browse", "Browse all")}
          {tab("matches", "My matches")}
        </div>
      ) : (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-900">
          <Link to="/login" className="font-semibold underline">Log in</Link> to check your eligibility for each scholarship based on your profile.
        </div>
      )}

      {view === "browse" && (
        <section className="rounded-xl border border-slate-200 bg-white p-4 md:p-5" aria-label="Filters">
          <form onSubmit={onSearch} className="flex gap-2">
            <label htmlFor="sch-search" className="sr-only">Search scholarships</label>
            <input
              id="sch-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Scholarship, organisation or university"
              className="min-h-[48px] min-w-0 flex-1 rounded-xl border border-slate-300 px-4 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            />
            <button type="submit" className="min-h-[48px] rounded-full bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700">
              Search
            </button>
          </form>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="sch-country" className="mb-1 block text-xs font-medium text-slate-600">Country</label>
              <select id="sch-country" value={query.country} onChange={(e) => update("country", e.target.value)} className={selectClass}>
                <option value="">All countries</option>
                {filters.countries.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="sch-degree" className="mb-1 block text-xs font-medium text-slate-600">Study level</label>
              <select id="sch-degree" value={query.degree} onChange={(e) => update("degree", e.target.value)} className={selectClass}>
                <option value="">Any level</option>
                {filters.degree_levels.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="sch-category" className="mb-1 block text-xs font-medium text-slate-600">Funding type</label>
              <select id="sch-category" value={query.category} onChange={(e) => update("category", e.target.value)} className={selectClass}>
                <option value="">Any type</option>
                {filters.categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={query.include_closed === "true"}
                onChange={(e) => update("include_closed", e.target.checked ? "true" : "")}
                className="h-5 w-5 rounded border-slate-300 text-indigo-600"
              />
              Show closed scholarships
            </label>
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setParams(new URLSearchParams(), { replace: true });
                }}
                className="min-h-[44px] text-sm font-semibold text-indigo-700 hover:underline"
              >
                Clear all filters
              </button>
            )}
          </div>
        </section>
      )}

      {view === "matches" && !loading && !error && (
        <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
          Open scholarships checked against your profile, with your preferred country first. This is a guide only and
          doesn't guarantee a scholarship. <Link to="/profile" className="font-semibold text-indigo-700 underline">Update your profile</Link> for a more accurate check.
        </p>
      )}

      <p className="text-sm text-slate-500" aria-live="polite">
        {loading ? "Loading scholarships…" : error ? "" : `${rows.length} ${rows.length === 1 ? "scholarship" : "scholarships"}`}
      </p>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">
          Couldn't load scholarships: {error}
        </div>
      )}

      {!loading && !error && rows.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="font-semibold text-slate-800">No scholarships found.</p>
          <p className="mt-1 text-sm text-slate-500">Try different filters, or tick "Show closed scholarships".</p>
        </div>
      )}

      {!loading && !error && rows.length > 0 && (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {rows.map((s) => (
            <li key={s.id}><ScholarshipCard s={s} /></li>
          ))}
        </ul>
      )}
    </div>
  );
}
