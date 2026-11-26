import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, type CommunityFilters, type CommunityPostSummary, type User } from "../api/client";

const SORT_LABELS: Record<string, string> = { recent: "Most recent", helpful: "Most helpful", unanswered: "Unanswered" };

export function timeAgo(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function AuthorTag({ name, team }: { name: string; team: boolean }) {
  return team ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-indigo-600 px-2 py-0.5 text-xs font-semibold text-white">✓ {name}</span>
  ) : (
    <span className="text-xs font-medium text-slate-700">{name}</span>
  );
}

export function CommunityPage({ user }: { user: User | null }) {
  const [params, setParams] = useSearchParams();
  const [posts, setPosts] = useState<CommunityPostSummary[]>([]);
  const [pages, setPages] = useState(1);
  const [filters, setFilters] = useState<CommunityFilters | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState(params.get("q") ?? "");

  const query = {
    q: params.get("q") ?? "",
    category: params.get("category") ?? "",
    country: params.get("country") ?? "",
    sort: params.get("sort") ?? "recent",
    page: params.get("page") ?? "1",
  };
  const key = params.toString();
  const page = Number(query.page) || 1;

  useEffect(() => {
    api.getCommunityFilters().then(setFilters).catch(() => undefined);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .listPosts(query)
      .then((r) => {
        if (cancelled) return;
        setPosts(r.data);
        setPages(r.pages);
        setError("");
      })
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  function update(k: string, v: string) {
    const next = new URLSearchParams(params);
    if (v && !(k === "sort" && v === "recent")) next.set(k, v);
    else next.delete(k);
    if (k !== "page") next.delete("page");
    setParams(next, { replace: k !== "page" });
  }

  function onSearch(e: FormEvent) {
    e.preventDefault();
    update("q", search.trim());
  }

  const selectClass =
    "w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200";

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">Student Community</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900 md:text-3xl">Ask students who've been there</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Questions, experiences and warnings from other students. Moderated to keep out scams and false promises.
          </p>
        </div>
        <Link
          to={user ? "/community/new" : "/login"}
          className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          {user ? "+ Start a discussion" : "Log in to post"}
        </Link>
      </header>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5" aria-label="Filters">
        <form onSubmit={onSearch} className="flex gap-2">
          <label htmlFor="c-search" className="sr-only">Search discussions</label>
          <input
            id="c-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search discussions"
            className="min-h-[48px] min-w-0 flex-1 rounded-xl border border-slate-300 px-4 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
          />
          <button type="submit" className="min-h-[48px] rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700">Search</button>
        </form>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="c-cat" className="mb-1 block text-xs font-medium text-slate-600">Topic</label>
            <select id="c-cat" value={query.category} onChange={(e) => update("category", e.target.value)} className={selectClass}>
              <option value="">All topics</option>
              {filters?.categories.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="c-country" className="mb-1 block text-xs font-medium text-slate-600">Country</label>
            <select id="c-country" value={query.country} onChange={(e) => update("country", e.target.value)} className={selectClass}>
              <option value="">All countries</option>
              {filters?.countries.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="c-sort" className="mb-1 block text-xs font-medium text-slate-600">Sort</label>
            <select id="c-sort" value={query.sort} onChange={(e) => update("sort", e.target.value)} className={selectClass}>
              {(filters?.sorts ?? ["recent"]).map((s) => <option key={s} value={s}>{SORT_LABELS[s] ?? s}</option>)}
            </select>
          </div>
        </div>
      </section>

      {error && <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">Couldn't load discussions: {error}</p>}
      {loading && <p className="text-sm text-slate-500" aria-live="polite">Loading discussions…</p>}

      {!loading && !error && posts.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="font-semibold text-slate-800">No discussions found.</p>
          <p className="mt-1 text-sm text-slate-500">Try other filters, or start the conversation yourself.</p>
        </div>
      )}

      {!loading && posts.length > 0 && (
        <ul className="space-y-3">
          {posts.map((p) => (
            <li key={p.id}>
              <Link
                to={`/community/${p.id}`}
                className="block rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-indigo-300"
              >
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className={`rounded-full px-2.5 py-1 font-semibold ${p.category === "Scam Alerts" ? "bg-red-50 text-red-700" : "bg-slate-100 text-slate-700"}`}>
                    {p.category}
                  </span>
                  {p.country && <span className="text-slate-500">{p.country}</span>}
                </div>
                <h2 className="mt-2 font-bold leading-snug text-slate-900">{p.title}</h2>
                <p className="mt-1 line-clamp-2 text-sm text-slate-600">{p.excerpt}</p>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                  <AuthorTag name={p.author_name} team={p.is_team} />
                  <span>{timeAgo(p.created_at)}</span>
                  <span>{p.reply_count} {p.reply_count === 1 ? "reply" : "replies"}</span>
                  <span>{p.helpful_count} found helpful</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {pages > 1 && (
        <nav className="flex items-center justify-between" aria-label="Pages">
          <button type="button" disabled={page <= 1} onClick={() => update("page", String(page - 1))} className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-sm font-semibold disabled:opacity-40">
            ← Newer
          </button>
          <span className="text-sm text-slate-500">Page {page} of {pages}</span>
          <button type="button" disabled={page >= pages} onClick={() => update("page", String(page + 1))} className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-sm font-semibold disabled:opacity-40">
            Older →
          </button>
        </nav>
      )}
    </div>
  );
}
