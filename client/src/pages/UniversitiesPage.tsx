import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, type University } from "../api/client";

export function UniversityMark({ initials, large = false }: { initials: string; large?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-xl bg-indigo-600 font-bold text-white ${
        large ? "h-16 w-16 text-lg" : "h-12 w-12 text-sm"
      }`}
    >
      {initials}
    </div>
  );
}

export function UniversitiesPage() {
  const [params, setParams] = useSearchParams();
  const [universities, setUniversities] = useState<University[]>([]);
  const [countries, setCountries] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState(params.get("q") ?? "");

  const q = params.get("q") ?? "";
  const country = params.get("country") ?? "";

  useEffect(() => {
    api.getUniversityFilters().then((r) => setCountries(r.countries)).catch(() => setCountries([]));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .listUniversities({ q, country })
      .then((r) => !cancelled && setUniversities(r.data))
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [q, country]);

  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  function onSearch(e: FormEvent) {
    e.preventDefault();
    update("q", search.trim());
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">University Explorer</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900 md:text-3xl">Find universities</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-600 md:text-base">
          Browse universities in our study destinations and go straight to their official websites.
        </p>
      </header>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5" aria-label="Filters">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <form onSubmit={onSearch} className="flex gap-2 md:col-span-2">
            <label htmlFor="uni-search" className="sr-only">Search universities</label>
            <input
              id="uni-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="University name or city"
              className="min-h-[48px] min-w-0 flex-1 rounded-xl border border-slate-300 px-4 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            />
            <button type="submit" className="min-h-[48px] rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700">
              Search
            </button>
          </form>
          <div>
            <label htmlFor="uni-country" className="sr-only">Country</label>
            <select
              id="uni-country"
              value={country}
              onChange={(e) => update("country", e.target.value)}
              className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            >
              <option value="">All countries</option>
              {countries.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>
        {(q || country) && (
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
        {loading ? "Loading universities…" : error ? "" : `${universities.length} ${universities.length === 1 ? "university" : "universities"} found`}
      </p>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">
          Couldn't load universities: {error}. Check that the server is running, then refresh.
        </div>
      )}

      {!loading && !error && universities.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="font-semibold text-slate-800">No universities match your search.</p>
          <p className="mt-1 text-sm text-slate-500">Try another name, city or country.</p>
        </div>
      )}

      {!loading && !error && universities.length > 0 && (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {universities.map((u) => (
            <li key={u.id}>
              <Link
                to={`/universities/${u.id}`}
                className="flex h-full items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-indigo-300"
              >
                <UniversityMark initials={u.initials} />
                <div className="min-w-0">
                  <h2 className="font-bold leading-snug text-slate-900">{u.name}</h2>
                  <p className="mt-1 text-sm text-slate-600">{[u.city, u.country].filter(Boolean).join(", ")}</p>
                  <span className="mt-3 inline-block text-sm font-semibold text-indigo-700">View details →</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
