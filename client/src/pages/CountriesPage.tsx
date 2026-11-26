import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, type Country } from "../api/client";
import { VerificationBadge } from "../components/VerificationBadge";

const SORT_OPTIONS = [
  { value: "name", label: "Recommended order" },
  { value: "tuition_low", label: "Lowest tuition first" },
  { value: "living_low", label: "Lowest living cost first" },
];
const TUITION_OPTIONS = [0, 5000, 10000, 20000, 40000];
const LIVING_OPTIONS = [500, 800, 1000, 1500, 2000];

const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

function CardSkeleton() {
  return (
    <div className="animate-pulse rounded-2xl border border-slate-200 bg-white p-5" aria-hidden="true">
      <div className="h-6 w-1/2 rounded bg-slate-200" />
      <div className="mt-3 h-4 w-full rounded bg-slate-100" />
      <div className="mt-2 h-4 w-4/5 rounded bg-slate-100" />
      <div className="mt-6 h-16 rounded-xl bg-slate-100" />
    </div>
  );
}

export function CountriesPage() {
  const [params, setParams] = useSearchParams();
  const [countries, setCountries] = useState<Country[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState(params.get("q") ?? "");

  const query = {
    q: params.get("q") ?? "",
    max_tuition: params.get("max_tuition") ?? "",
    max_living: params.get("max_living") ?? "",
    sort: params.get("sort") ?? "name",
  };
  const queryKey = params.toString();

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .listCountries(query)
      .then((res) => !cancelled && setCountries(res.data))
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryKey]);

  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value && !(key === "sort" && value === "name")) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  function onSearch(e: FormEvent) {
    e.preventDefault();
    update("q", search.trim());
  }

  const hasFilters = Boolean(query.q || query.max_tuition || query.max_living || query.sort !== "name");
  const selectClass =
    "w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200";

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">Country Explorer</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900 md:text-3xl">Where could you study?</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-600 md:text-base">
          Compare tuition, living costs, work rights and intakes across our study destinations.
        </p>
      </header>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5" aria-label="Filters">
        <form onSubmit={onSearch} className="flex gap-2">
          <label htmlFor="country-search" className="sr-only">Search countries</label>
          <input
            id="country-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search e.g. research, engineering, Germany"
            className="min-h-[48px] min-w-0 flex-1 rounded-xl border border-slate-300 px-4 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
          />
          <button
            type="submit"
            className="min-h-[48px] rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Search
          </button>
        </form>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="max-tuition" className="mb-1 block text-xs font-medium text-slate-600">
              Tuition from (per year)
            </label>
            <select
              id="max-tuition"
              value={query.max_tuition}
              onChange={(e) => update("max_tuition", e.target.value)}
              className={selectClass}
            >
              <option value="">Any tuition</option>
              {TUITION_OPTIONS.map((v) => (
                <option key={v} value={v}>{v === 0 ? "Free tuition available" : `Up to ${usd(v)}`}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="max-living" className="mb-1 block text-xs font-medium text-slate-600">
              Living cost from (per month)
            </label>
            <select
              id="max-living"
              value={query.max_living}
              onChange={(e) => update("max_living", e.target.value)}
              className={selectClass}
            >
              <option value="">Any living cost</option>
              {LIVING_OPTIONS.map((v) => (
                <option key={v} value={v}>Up to {usd(v)}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="sort" className="mb-1 block text-xs font-medium text-slate-600">Sort by</label>
            <select id="sort" value={query.sort} onChange={(e) => update("sort", e.target.value)} className={selectClass}>
              {SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
        </div>

        {hasFilters && (
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setParams(new URLSearchParams(), { replace: true });
            }}
            className="mt-3 min-h-[44px] text-sm font-semibold text-indigo-700 hover:underline"
          >
            Clear all filters
          </button>
        )}
      </section>

      <p className="text-sm text-slate-500" aria-live="polite">
        {loading ? "Loading countries…" : error ? "" : `${countries.length} ${countries.length === 1 ? "country" : "countries"} found`}
      </p>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">
          Couldn't load countries: {error}. Check that the server is running, then refresh.
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => <CardSkeleton key={i} />)}
        </div>
      ) : !error && countries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="font-semibold text-slate-800">No countries match these filters.</p>
          <p className="mt-1 text-sm text-slate-500">Try a higher budget or a different search.</p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {countries.map((c) => (
            <li key={c.id}>
              <Link
                to={`/countries/${c.slug}`}
                className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-indigo-300"
              >
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-lg font-bold text-slate-900">
                    <span className="mr-2" aria-hidden="true">{c.flag_emoji}</span>
                    {c.name}
                  </h2>
                  <VerificationBadge
                    compact
                    status={c.verification_status}
                    needsReview={c.needs_review}
                    lastVerifiedAt={c.last_verified_at}
                  />
                </div>
                {c.tagline && <p className="mt-2 text-sm leading-relaxed text-slate-600">{c.tagline}</p>}
                <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-sm">
                  <div>
                    <dt className="text-xs text-slate-500">Tuition</dt>
                    <dd className="font-medium text-slate-800">{c.tuition_summary ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Living cost</dt>
                    <dd className="font-medium text-slate-800">{c.living_cost_summary ?? "—"}</dd>
                  </div>
                </dl>
                <div className="mt-4 flex items-center justify-between text-sm">
                  <span className="text-slate-500">
                    {c.universities_count} {c.universities_count === 1 ? "university" : "universities"}
                  </span>
                  <span className="font-semibold text-indigo-700">View details →</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
