import { AnimatePresence, motion } from "framer-motion";
import { lazy, Suspense, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api, type Country, type Professor, type University } from "../api/client";
import { Icon } from "../components/ui/Icon";
import { CardSkeleton, Stagger, StaggerItem } from "../components/ui/Motion";
import { VerificationBadge } from "../components/VerificationBadge";

const WorldMap = lazy(() => import("../components/WorldMap").then((m) => ({ default: m.WorldMap })));

const SORT_OPTIONS = [
  { value: "name", label: "Recommended" },
  { value: "tuition_low", label: "Lowest tuition first" },
  { value: "living_low", label: "Lowest living cost first" },
];
const TUITION_OPTIONS = [0, 5000, 10000, 20000, 40000];
const LIVING_OPTIONS = [500, 800, 1000, 1500, 2000];
const usd = (n: number | null) => (n == null ? "?" : `$${n.toLocaleString("en-US")}`);

type Tab = "all" | "countries" | "universities" | "professors";
const TABS: { key: Tab; label: string }[] = [
  { key: "all", label: "All" },
  { key: "countries", label: "Countries" },
  { key: "universities", label: "Universities" },
  { key: "professors", label: "Professors" },
];

export function ExplorePage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const q = params.get("q") ?? "";
  const applied = { max_tuition: params.get("max_tuition") ?? "", max_living: params.get("max_living") ?? "", sort: params.get("sort") ?? "name" };
  const tab = (params.get("tab") as Tab) || "all";

  const [search, setSearch] = useState(q);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draft, setDraft] = useState(applied);
  const [countries, setCountries] = useState<Country[] | null>(null);
  const [allCountries, setAllCountries] = useState<Country[]>([]);
  const [unis, setUnis] = useState<University[] | null>(null);
  const [profs, setProfs] = useState<Professor[] | null>(null);
  const [compare, setCompare] = useState<string[]>([]);

  const key = params.toString();
  useEffect(() => {
    setCountries(null);
    setUnis(null);
    setProfs(null);
    api.listCountries({ q, ...applied }).then((r) => setCountries(r.data)).catch(() => setCountries([]));
    api.listUniversities({ q }).then((r) => setUnis(r.data)).catch(() => setUnis([]));
    api.listProfessors({ q }).then((r) => setProfs(r.data)).catch(() => setProfs([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    api.listCountries({}).then((r) => setAllCountries(r.data)).catch(() => undefined);
  }, []);

  function set(next: Record<string, string>) {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) (v && !(k === "sort" && v === "name") && !(k === "tab" && v === "all") ? p.set(k, v) : p.delete(k));
    setParams(p, { replace: true });
  }

  function onSearch(e: FormEvent) {
    e.preventDefault();
    set({ q: search.trim() });
  }

  function applyFilters() {
    set(draft);
    setFiltersOpen(false);
  }

  const activeFilters = [
    applied.max_tuition && `Tuition ≤ ${usd(Number(applied.max_tuition))}`,
    applied.max_living && `Living ≤ ${usd(Number(applied.max_living))}/mo`,
    applied.sort !== "name" && SORT_OPTIONS.find((s) => s.value === applied.sort)?.label,
  ].filter(Boolean) as string[];

  const show = (t: Tab) => tab === "all" || tab === t;
  const counts = useMemo(() => ({ countries: countries?.length ?? 0, universities: unis?.length ?? 0, professors: profs?.length ?? 0 }), [countries, unis, profs]);
  const selectClass = "min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-200";

  return (
    <div className="space-y-6">
      <header className="text-center md:text-left">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-600">Explore</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 md:text-5xl">
          Where could <span className="bb-gradient-text">you</span> study?
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-600 md:mx-0 md:text-base">Countries, universities and professors in one place. Tap a glowing country on the map to dive in.</p>
      </header>

      {/* Google-style search: icon inside the box, filter button beside it */}
      <div className="sticky top-[72px] z-20">
        <form onSubmit={onSearch} className="flex items-center gap-2" role="search">
          <div className="group relative flex-1">
            <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 transition group-focus-within:text-indigo-600" />
            <label htmlFor="explore-q" className="sr-only">Search countries, universities and professors</label>
            <input
              id="explore-q"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={typeof window !== "undefined" && window.innerWidth < 640 ? "Search Germany, AI, TUM…" : "Search countries, universities, professors…"}
              className="h-14 w-full rounded-full border border-slate-200 bg-white pl-12 pr-12 text-base text-slate-900 shadow-lg shadow-slate-900/5 transition focus:border-indigo-400 focus:outline-none focus:ring-4 focus:ring-indigo-200"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  set({ q: "" });
                }}
                className="absolute right-3 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100"
                aria-label="Clear search"
              >
                <Icon name="x" className="h-4 w-4" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setDraft(applied);
              setFiltersOpen((o) => !o);
            }}
            aria-expanded={filtersOpen}
            aria-controls="explore-filters"
            aria-label="Filters"
            className={`relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full border shadow-lg shadow-slate-900/5 transition ${
              filtersOpen || activeFilters.length ? "border-indigo-500 bg-gradient-to-br from-indigo-600 to-violet-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300"
            }`}
          >
            <Icon name="filter" className="h-6 w-6" strokeWidth={2} />
            {activeFilters.length > 0 && !filtersOpen && (
              <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-fuchsia-500 text-[11px] font-bold text-white ring-2 ring-white">{activeFilters.length}</span>
            )}
          </button>
        </form>

        <AnimatePresence initial={false}>
          {filtersOpen && (
            <motion.div
              id="explore-filters"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="bb-card mt-3 grid gap-3 p-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="f-tuition" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Tuition from</label>
                  <select id="f-tuition" value={draft.max_tuition} onChange={(e) => setDraft({ ...draft, max_tuition: e.target.value })} className={selectClass}>
                    <option value="">Any tuition</option>
                    {TUITION_OPTIONS.map((t) => (
                      <option key={t} value={t}>{t === 0 ? "Free (no tuition)" : `Up to ${usd(t)} / year`}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="f-living" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Living cost from</label>
                  <select id="f-living" value={draft.max_living} onChange={(e) => setDraft({ ...draft, max_living: e.target.value })} className={selectClass}>
                    <option value="">Any living cost</option>
                    {LIVING_OPTIONS.map((t) => (
                      <option key={t} value={t}>Up to {usd(t)} / month</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="f-sort" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Sort by</label>
                  <select id="f-sort" value={draft.sort} onChange={(e) => setDraft({ ...draft, sort: e.target.value })} className={selectClass}>
                    {SORT_OPTIONS.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>
                </div>
                <div className="flex gap-2 sm:col-span-3">
                  <button type="button" onClick={applyFilters} className="min-h-[48px] flex-1 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25">
                    Apply Filter
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const reset = { max_tuition: "", max_living: "", sort: "name" };
                      setDraft(reset);
                      set(reset);
                      setFiltersOpen(false);
                    }}
                    className="min-h-[48px] rounded-xl border border-slate-300 px-5 text-sm font-semibold text-slate-700"
                  >
                    Reset
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {activeFilters.length > 0 && !filtersOpen && (
          <div className="mt-2 flex flex-wrap gap-2">
            {activeFilters.map((f) => (
              <span key={f} className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">{f}</span>
            ))}
          </div>
        )}
      </div>

      {/* Result type switcher */}
      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Show">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => set({ tab: t.key })}
            className={`relative min-h-[40px] shrink-0 rounded-full px-4 text-sm font-semibold transition ${tab === t.key ? "text-white" : "bg-white text-slate-600 hover:text-slate-900"}`}
          >
            {tab === t.key && <motion.span layoutId="explore-tab" className="absolute inset-0 -z-10 rounded-full bg-slate-900 dark:bg-indigo-600" />}
            {t.label}
            {t.key !== "all" && <span className="ml-1.5 opacity-70">{counts[t.key]}</span>}
          </button>
        ))}
      </div>

      {show("countries") && !q && (
        <Suspense fallback={<div className="bb-skeleton aspect-[960/470] w-full rounded-3xl" />}>
          <WorldMap countries={allCountries} />
        </Suspense>
      )}

      {show("countries") && (
        <section aria-labelledby="h-countries">
          <SectionTitle id="h-countries" title="Countries" count={countries?.length} />
          {countries === null ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <CardSkeleton key={i} />)}</div>
          ) : countries.length === 0 ? (
            <Empty text="No countries match. Try a different search or reset the filters." />
          ) : (
            <Stagger className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {countries.map((c) => {
                const picked = compare.includes(c.slug);
                return (
                  <StaggerItem key={c.id}>
                    <article className="bb-card bb-lift group relative h-full overflow-hidden p-5">
                      <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-gradient-to-br from-indigo-500/10 to-fuchsia-500/10 transition group-hover:scale-150" aria-hidden="true" />
                      <div className="relative flex items-start justify-between gap-3">
                        <Link to={`/countries/${c.slug}`} className="min-w-0">
                          <span className="text-4xl leading-none">{c.flag_emoji}</span>
                          <h3 className="mt-2 text-xl font-extrabold text-slate-900 group-hover:text-indigo-700">{c.name}</h3>
                        </Link>
                        <button
                          type="button"
                          onClick={() => setCompare((list) => (picked ? list.filter((s) => s !== c.slug) : list.length >= 3 ? list : [...list, c.slug]))}
                          aria-pressed={picked}
                          className={`flex min-h-[36px] items-center gap-1 rounded-full border px-3 text-xs font-bold transition ${picked ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300 text-slate-600 hover:border-indigo-400"}`}
                        >
                          <Icon name={picked ? "check" : "scale"} className="h-3.5 w-3.5" /> {picked ? "Added" : "Compare"}
                        </button>
                      </div>
                      {c.tagline && <p className="relative mt-1 text-sm text-slate-600">{c.tagline}</p>}
                      <dl className="relative mt-4 grid grid-cols-2 gap-2 text-sm">
                        <div className="rounded-xl bg-slate-50 p-3">
                          <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Tuition / yr</dt>
                          <dd className="mt-0.5 font-bold text-slate-900">{c.tuition_min_usd === 0 ? "Free" : usd(c.tuition_min_usd)}<span className="font-normal text-slate-500">–{usd(c.tuition_max_usd)}</span></dd>
                        </div>
                        <div className="rounded-xl bg-slate-50 p-3">
                          <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Living / mo</dt>
                          <dd className="mt-0.5 font-bold text-slate-900">{usd(c.living_cost_monthly_min_usd)}<span className="font-normal text-slate-500">–{usd(c.living_cost_monthly_max_usd)}</span></dd>
                        </div>
                      </dl>
                      <div className="relative mt-4 flex items-center justify-between">
                        <VerificationBadge compact status={c.verification_status} needsReview={c.needs_review} lastVerifiedAt={c.last_verified_at} />
                        <Link to={`/countries/${c.slug}`} className="text-sm font-semibold text-indigo-700">Explore →</Link>
                      </div>
                    </article>
                  </StaggerItem>
                );
              })}
            </Stagger>
          )}
        </section>
      )}

      {show("universities") && (
        <section aria-labelledby="h-unis">
          <SectionTitle id="h-unis" title="Universities" count={unis?.length} to="/universities" />
          {unis === null ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <CardSkeleton key={i} lines={1} />)}</div>
          ) : unis.length === 0 ? (
            <Empty text="No universities match your search." />
          ) : (
            <Stagger className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(tab === "all" ? unis.slice(0, 6) : unis).map((u) => (
                <StaggerItem key={u.id}>
                  <Link to={`/universities/${u.id}`} className="bb-card bb-lift flex h-full items-center gap-3 p-4">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-800 to-indigo-700 text-sm font-black text-white">{u.initials}</span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-slate-900">{u.name}</span>
                      <span className="block truncate text-xs text-slate-500">{[u.city, u.country].filter(Boolean).join(", ")}</span>
                    </span>
                  </Link>
                </StaggerItem>
              ))}
            </Stagger>
          )}
        </section>
      )}

      {show("professors") && (
        <section aria-labelledby="h-profs">
          <SectionTitle id="h-profs" title="Professors" count={profs?.length} to="/professors" />
          {profs === null ? (
            <div className="grid gap-3 sm:grid-cols-2">{[0, 1].map((i) => <CardSkeleton key={i} lines={2} />)}</div>
          ) : profs.length === 0 ? (
            <Empty text="No professors listed yet. Admins can add verified professors from the admin console." />
          ) : (
            <Stagger className="grid gap-3 sm:grid-cols-2">
              {(tab === "all" ? profs.slice(0, 4) : profs).map((p) => (
                <StaggerItem key={p.id}>
                  <Link to={`/professors/${p.id}`} className="bb-card bb-lift block h-full p-4">
                    <p className="font-semibold text-slate-900">{p.name}</p>
                    <p className="text-xs text-slate-500">{p.designation} · {p.department}{p.university ? ` · ${p.university.name}` : ""}</p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {p.research_areas.slice(0, 3).map((r) => (
                        <span key={r.id} className="rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700">{r.field_name}</span>
                      ))}
                    </div>
                  </Link>
                </StaggerItem>
              ))}
            </Stagger>
          )}
        </section>
      )}

      {/* Floating compare bar */}
      <AnimatePresence>
        {compare.length > 0 && (
          <motion.div initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }} className="fixed inset-x-4 bottom-24 z-40 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl bg-slate-900 p-3 pl-5 text-white shadow-2xl lg:bottom-6">
            <span className="text-sm font-semibold">{compare.length} selected <span className="text-white/60">(up to 3)</span></span>
            <span className="flex gap-2">
              <button type="button" onClick={() => setCompare([])} className="min-h-[40px] rounded-xl px-3 text-sm text-white/70 hover:text-white">Clear</button>
              <button
                type="button"
                disabled={compare.length < 2}
                onClick={() => navigate(`/compare?c=${compare.join(",")}`)}
                className="min-h-[40px] rounded-xl bg-gradient-to-r from-indigo-500 to-fuchsia-500 px-4 text-sm font-bold disabled:opacity-40"
              >
                Compare →
              </button>
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SectionTitle({ id, title, count, to }: { id: string; title: string; count?: number; to?: string }) {
  return (
    <div className="mb-3 flex items-end justify-between">
      <h2 id={id} className="text-xl font-bold text-slate-900">
        {title} {count != null && <span className="text-base font-semibold text-slate-400">{count}</span>}
      </h2>
      {to && <Link to={to} className="text-sm font-semibold text-indigo-700 hover:underline">See all →</Link>}
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">{text}</p>;
}
