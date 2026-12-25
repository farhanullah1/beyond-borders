import { useEffect, useState, type FormEvent } from "react";
import { FLAGS } from "../lib/countryMeta";
import { Flag } from "../components/ui/Flag";
import { Link, useSearchParams } from "react-router-dom";
import { api, type Professor } from "../api/client";
import { VerificationBadge } from "../components/VerificationBadge";
import { PageHeader } from "../components/ui/Heading";

const selectClass =
  "w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200";

export function DemoBadge() {
  return (
    <span className="inline-flex rounded-full border border-fuchsia-200 bg-fuchsia-50 px-2.5 py-1 text-xs font-semibold text-fuchsia-800">
      Demo profile
    </span>
  );
}

export function ProfessorsPage() {
  const [params, setParams] = useSearchParams();
  const [rows, setRows] = useState<Professor[]>([]);
  const [filters, setFilters] = useState<{ research_areas: string[]; countries: string[] }>({ research_areas: [], countries: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState(params.get("q") ?? "");

  const query = {
    q: params.get("q") ?? "",
    country: params.get("country") ?? "",
    area: params.get("area") ?? "",
    open_only: params.get("open_only") === "true" ? "true" : "",
  };
  const key = params.toString();

  useEffect(() => {
    api.getProfessorFilters().then(setFilters).catch(() => undefined);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .listProfessors(query)
      .then((r) => !cancelled && setRows(r.data))
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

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

  const hasFilters = Boolean(query.q || query.country || query.area || query.open_only);
  const hasDemo = rows.some((r) => r.is_demo);

  return (
    <div className="space-y-6">
      <PageHeader tone="sky" icon="cap" title="Find a research supervisor">
        <p>Search professors by research area and university, then draft a respectful first email. You always send it yourself.</p>
      </PageHeader>

      <section className="rounded-xl border border-slate-200 bg-white p-4 md:p-5" aria-label="Filters">
        <form onSubmit={onSearch} className="flex gap-2">
          <label htmlFor="prof-search" className="sr-only">Search professors</label>
          <input
            id="prof-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name, lab, university or topic"
            className="min-h-[48px] min-w-0 flex-1 rounded-xl border border-slate-300 px-4 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
          />
          <button type="submit" className="min-h-[48px] rounded-full bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700">
            Search
          </button>
        </form>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="prof-area" className="mb-1 block text-xs font-medium text-slate-600">Research area</label>
            <select id="prof-area" value={query.area} onChange={(e) => update("area", e.target.value)} className={selectClass}>
              <option value="">All areas</option>
              {filters.research_areas.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="prof-country" className="mb-1 block text-xs font-medium text-slate-600">Country</label>
            <select id="prof-country" value={query.country} onChange={(e) => update("country", e.target.value)} className={selectClass}>
              <option value="">All countries</option>
              {filters.countries.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={query.open_only === "true"}
              onChange={(e) => update("open_only", e.target.checked ? "true" : "")}
              className="h-5 w-5 rounded border-slate-300 text-indigo-600"
            />
            Only show professors listed as taking students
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

      {hasDemo && (
        <p className="rounded-xl border border-fuchsia-200 bg-fuchsia-50 p-3 text-sm text-fuchsia-900" role="note">
          You're seeing fictional demo profiles for testing. They don't appear on the live site. Real professors are added once
          checked against their university's faculty page.
        </p>
      )}

      <p className="text-sm text-slate-500" aria-live="polite">
        {loading ? "Loading professors…" : error ? "" : `${rows.length} ${rows.length === 1 ? "professor" : "professors"} found`}
      </p>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">
          Couldn't load professors: {error}
        </div>
      )}

      {!loading && !error && rows.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="font-semibold text-slate-800">{hasFilters ? "No professors match these filters." : "No professors have been added yet."}</p>
          <p className="mt-1 text-sm text-slate-500">
            {hasFilters ? "Try a broader search." : "Professors are added after checking their university's faculty pages."}
          </p>
        </div>
      )}

      {!loading && !error && rows.length > 0 && (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {rows.map((p) => (
            <li key={p.id}>
              <Link
                to={`/professors/${p.id}`}
                className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-5 transition hover:border-indigo-300 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-indigo-300"
              >
                <div className="flex flex-wrap gap-2">
                  {p.is_demo && <DemoBadge />}
                  <VerificationBadge compact status={p.verification_status} needsReview={p.needs_review} lastVerifiedAt={p.last_verified_at} />
                </div>
                <h2 className="mt-3 font-bold leading-snug text-slate-900">{p.name}</h2>
                <p className="mt-1 text-sm text-slate-600">{p.designation}</p>
                <p className="mt-1 text-sm font-semibold text-slate-700">
                  <Flag emoji={p.university ? FLAGS[p.university.country] : null} className="mr-1.5" />
                  {[p.university?.name, p.university?.country].filter(Boolean).join(", ")}
                </p>
                <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Research areas">
                  {p.research_areas.map((a) => (
                    <li key={a.id} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">{a.field_name}</li>
                  ))}
                </ul>
                <p className="mt-auto pt-4 text-xs text-slate-500">Supervision: {p.supervision_status}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
