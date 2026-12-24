import { AnimatePresence, motion } from "framer-motion";
import { lazy, Suspense, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api, type Country, type Professor, type Scholarship, type University } from "../api/client";
import { CountryShape } from "../components/CountryShape";
import { Icon } from "../components/ui/Icon";
import { FLAGS, kusd, shortMonth, toneFor } from "../lib/countryMeta";
import { CardSkeleton, Stagger, StaggerItem } from "../components/ui/Motion";
import { VerificationBadge } from "../components/VerificationBadge";

const Globe = lazy(() => import("../components/Globe").then((m) => ({ default: m.Globe })));

const SORT_OPTIONS = [
  { value: "name", label: "Recommended" },
  { value: "tuition_low", label: "Lowest tuition first" },
  { value: "living_low", label: "Lowest living cost first" },
];
const TUITION_OPTIONS = [0, 5000, 10000, 20000, 40000];
const LIVING_OPTIONS = [500, 800, 1000, 1500, 2000];
const usd = (n: number | null) => (n == null ? "?" : `$${n.toLocaleString("en-US")}`);

// Shortcuts in each section's colour (see "Section colours" in index.css).
const SHORTCUTS: { to: string; title: string; hint: string; icon: "wallet" | "book" | "shield" | "chat" | "scale" | "building"; tone: string }[] = [
  { to: "/scholarships", title: "Find scholarships", hint: "Open and upcoming", icon: "wallet", tone: "gold" },
  { to: "/guides", title: "Application guide", hint: "Step by step", icon: "book", tone: "green" },
  { to: "/visa", title: "Visa checklists", hint: "Money and documents", icon: "shield", tone: "red" },
  { to: "/assistant", title: "Ask a question", hint: "Answers in seconds", icon: "chat", tone: "blue" },
  { to: "/compare", title: "Compare countries", hint: "Costs side by side", icon: "scale", tone: "navy" },
  { to: "/universities", title: "Universities", hint: "Official websites", icon: "building", tone: "sky" },
];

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
  const [closing, setClosing] = useState<Scholarship[] | null>(null);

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
    // Scholarships closing soonest (the list already leaves out closed ones).
    api
      .listScholarships({})
      .then((r) => setClosing(r.data.filter((x) => x.timeline_status === "Open").slice(0, 10)))
      .catch(() => setClosing([]));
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
      <section className="relative grid items-center gap-6 overflow-hidden rounded-[1.75rem] bg-ink-900 px-5 pb-6 pt-8 text-white shadow-[inset_0_-6px_0_rgba(10,26,51,0.35)] sm:px-8 lg:grid-cols-[1.08fr_0.92fr] lg:gap-10 lg:px-11 lg:py-11 dark:bg-[#17335f]">
          <div className="relative z-10">
            <h1 className="max-w-[15ch] text-[2.55rem] font-semibold leading-[1.02] text-white sm:text-[3.3rem] lg:text-[4rem]">
              Choose a country, find the funding, apply with confidence.
            </h1>
            <p className="mt-5 max-w-[34rem] text-[16px] leading-relaxed text-white/80 md:text-[18px]">
              Compare {allCountries.length || "the"} destinations, see the scholarships you qualify for, and keep every deadline in one place. Made for students in Pakistan, with the official source behind every figure.
            </p>
            <div className="mt-6">
        <form onSubmit={onSearch} className="flex items-center gap-2" role="search">
          <div className="group relative flex-1">
            <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-600" />
            <label htmlFor="explore-q" className="sr-only">Search countries, universities and professors</label>
            <input
              id="explore-q"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={typeof window !== "undefined" && window.innerWidth < 640 ? "Search Germany, AI, TUM…" : "Search countries, universities, professors…"}
              className="h-14 w-full rounded-2xl border border-slate-300 bg-white pl-12 pr-12 text-base text-slate-900 shadow-[0_10px_30px_-18px_rgba(15,39,66,0.5)] focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-100"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  set({ q: "" });
                }}
                className="absolute right-3 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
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
            className={`relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border transition-colors ${
              filtersOpen || activeFilters.length ? "border-gold-400 bg-gold-400 text-ink-950" : "border-white/25 bg-white/10 text-white hover:bg-white/20"
            }`}
          >
            <Icon name="filter" className="h-6 w-6" strokeWidth={2} />
            {activeFilters.length > 0 && !filtersOpen && (
              <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-stamp-600 text-[11px] font-bold text-white ring-2 ring-ink-900">{activeFilters.length}</span>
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
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="bb-card mt-3 grid gap-3 p-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="f-tuition" className="mb-1 block text-sm font-medium text-slate-700">Tuition</label>
                  <select id="f-tuition" value={draft.max_tuition} onChange={(e) => setDraft({ ...draft, max_tuition: e.target.value })} className={selectClass}>
                    <option value="">Any tuition</option>
                    {TUITION_OPTIONS.map((t) => (
                      <option key={t} value={t}>{t === 0 ? "Free (no tuition)" : `Up to ${usd(t)} / year`}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="f-living" className="mb-1 block text-sm font-medium text-slate-700">Living costs</label>
                  <select id="f-living" value={draft.max_living} onChange={(e) => setDraft({ ...draft, max_living: e.target.value })} className={selectClass}>
                    <option value="">Any living cost</option>
                    {LIVING_OPTIONS.map((t) => (
                      <option key={t} value={t}>Up to {usd(t)} / month</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="f-sort" className="mb-1 block text-sm font-medium text-slate-700">Sort by</label>
                  <select id="f-sort" value={draft.sort} onChange={(e) => setDraft({ ...draft, sort: e.target.value })} className={selectClass}>
                    {SORT_OPTIONS.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>
                </div>
                <div className="flex gap-2 sm:col-span-3">
                  <button type="button" onClick={applyFilters} className="min-h-[48px] flex-1 rounded-full bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700">
                    Show results
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const reset = { max_tuition: "", max_living: "", sort: "name" };
                      setDraft(reset);
                      set(reset);
                      setFiltersOpen(false);
                    }}
                    className="min-h-[48px] rounded-lg border border-slate-300 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Clear filters
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {activeFilters.length > 0 && !filtersOpen && (
          <div className="mt-2 flex flex-wrap gap-2">
            {activeFilters.map((f) => (
              <span key={f} className="rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold text-white">{f}</span>
            ))}
          </div>
        )}
            </div>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <Link to="/scholarships" className="bb-btn bb-btn-gold">
                <Icon name="wallet" className="h-4 w-4" /> Find scholarships
              </Link>
              <button type="button" onClick={() => set({ tab: "countries" })} className="bb-btn bb-btn-white">
                <Icon name="globe" className="h-4 w-4" /> {allCountries.length || ""} countries
              </button>
              <button type="button" onClick={() => set({ tab: "universities" })} className="bb-btn bb-btn-glass">
                <Icon name="building" className="h-4 w-4" /> Universities
              </button>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-[300px] sm:max-w-[380px] lg:max-w-[500px]">
            <div className="bb-globe-glow on-dark pointer-events-none absolute -inset-[12%] rounded-full" aria-hidden="true" />
            <Suspense fallback={<div className="aspect-square w-full rounded-full bg-white/10" />}>
              <Globe countries={allCountries} size={500} onDark className="relative mx-auto" />
            </Suspense>
            <p className="relative mt-2 text-center text-xs text-white/65">Drag to turn the globe. Select a country to open its guide.</p>
          </div>
      </section>

      <nav aria-label="Start here" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {SHORTCUTS.map((s) => (
          <Link key={s.to} to={s.to} className="bb-tile" data-tone={s.tone}>
            <span className="bb-tile-icon">
              <Icon name={s.icon} className="h-5 w-5" />
            </span>
            <span>
              <span className="bb-tile-title">{s.title}</span>
              <span className="bb-tile-hint">{s.hint}</span>
            </span>
          </Link>
        ))}
      </nav>

      <ClosingSoon items={closing} />

      {/* Result type switcher */}
      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Show">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => set({ tab: t.key })}
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors ${
              tab === t.key ? "bg-ink-900 text-white dark:bg-avion-600" : "border border-slate-300 bg-white text-slate-700 hover:border-avion-400"
            }`}
          >
            {t.label}
            {t.key !== "all" && <span className={`tabular-nums ${tab === t.key ? "text-white/70" : "text-slate-400"}`}>{counts[t.key]}</span>}
          </button>
        ))}
      </div>

      {show("countries") && (
        <section aria-labelledby="h-countries">
          <SectionTitle id="h-countries" title="Destinations" count={countries?.length} />
          {countries === null ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <CardSkeleton key={i} />)}</div>
          ) : countries.length === 0 ? (
            <Empty text="No countries match. Try a different search or reset the filters." />
          ) : (
            <Stagger className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {countries.map((c, idx) => (
                <StaggerItem key={c.id}>
                  <CountryCard
                    c={c}
                    tone={toneFor(c.code, idx)}
                    picked={compare.includes(c.slug)}
                    onCompare={() =>
                      setCompare((list) => (list.includes(c.slug) ? list.filter((x) => x !== c.slug) : list.length >= 3 ? list : [...list, c.slug]))
                    }
                  />
                </StaggerItem>
              ))}
            </Stagger>
          )}
        </section>
      )}

      {show("universities") && (
        <section aria-labelledby="h-unis">
          <SectionTitle id="h-unis" title="Universities" count={unis?.length} to="/universities" tone="sky" />
          {unis === null ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <CardSkeleton key={i} lines={1} />)}</div>
          ) : unis.length === 0 ? (
            <Empty text="No universities match your search." />
          ) : (
            <Stagger className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(tab === "all" ? unis.slice(0, 6) : unis).map((u) => (
                <StaggerItem key={u.id}>
                  <Link to={`/universities/${u.id}`} className="bb-card bb-lift flex h-full items-center gap-3 p-3.5">
                    <span className="font-display flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-ink-900 text-sm font-bold text-white dark:bg-avion-700">{u.initials}</span>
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
          <SectionTitle id="h-profs" title="Professors" count={profs?.length} to="/professors" tone="green" />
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
                    <p className="text-xs text-slate-500">{[p.designation, p.department, p.university?.name].filter(Boolean).join(", ")}</p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {p.research_areas.slice(0, 3).map((r) => (
                        <span key={r.id} className="rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-800">{r.field_name}</span>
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
          <motion.div initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }} className="fixed inset-x-4 bottom-20 z-40 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl bg-ink-900 p-3 pl-5 text-white shadow-float lg:bottom-6">
            <span className="text-sm font-medium">{compare.length} of 3 chosen{compare.length < 2 && <span className="text-white/60">, pick one more</span>}</span>
            <span className="flex gap-2">
              <button type="button" onClick={() => setCompare([])} className="min-h-[40px] rounded-lg px-3 text-sm text-white/70 hover:text-white">Clear</button>
              <button
                type="button"
                disabled={compare.length < 2}
                onClick={() => navigate(`/compare?c=${compare.join(",")}`)}
                className="min-h-[40px] rounded-lg bg-avion-500 px-4 text-sm font-semibold hover:bg-avion-400 disabled:opacity-40"
              >
                Compare
              </button>
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** A section header on a band of the section's colour. */
function SectionTitle({ id, title, count, to, tone = "navy" }: { id: string; title: string; count?: number; to?: string; tone?: string }) {
  return (
    <div className="bb-band mb-4" data-tone={tone}>
      <h2 id={id}>
        {title} {count != null && <span className="bb-band-count tabular-nums">{count}</span>}
      </h2>
      {to && <Link to={to} className="bb-band-link">See all</Link>}
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">{text}</p>;
}

/** One destination, like an entry in an atlas: its outline, the essentials, and a link to its guide. */
function CountryCard({ c, tone, picked, onCompare }: { c: Country; tone: string; picked: boolean; onCompare: () => void }) {
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition-[border-color,box-shadow] duration-200 hover:shadow-card" style={{ ["--tone" as string]: tone }}>
      <Link to={`/countries/${c.slug}`} className="relative block h-40 overflow-hidden" aria-label={`${c.name}: open country guide`} style={{ background: `color-mix(in srgb, ${tone} 9%, transparent)` }}>
        <CountryShape
          code={c.code}
          color={tone}
          className="absolute -right-1 top-1/2 h-36 w-36 -translate-y-1/2 opacity-90 transition-transform duration-500 ease-out group-hover:scale-[1.05]"
        />
        <span className="absolute left-5 top-5 text-3xl leading-none" aria-hidden="true">{c.flag_emoji}</span>
        <span className="absolute bottom-4 left-5 max-w-[58%] font-display text-[1.7rem] font-semibold leading-[1.05] text-slate-900">{c.name}</span>
      </Link>
      <div className="flex flex-1 flex-col p-5 pt-4">
        {c.tagline && <p className="line-clamp-2 text-[15px] leading-relaxed text-slate-600">{c.tagline}</p>}
        <dl className="mt-4 grid grid-cols-3 gap-3 border-y border-slate-100 py-3 text-sm">
          <div>
            <dt className="text-xs text-slate-500">Tuition from</dt>
            <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">{c.tuition_min_usd === 0 ? "Free" : `${kusd(c.tuition_min_usd)}/yr`}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Living from</dt>
            <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">{kusd(c.living_cost_monthly_min_usd)}/mo</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Main intake</dt>
            <dd className="mt-0.5 font-semibold text-slate-900">{shortMonth(c.intakes?.[0]?.study_start)}</dd>
          </div>
        </dl>
        <div className="mt-auto flex items-center justify-between gap-2 pt-4">
          <VerificationBadge compact status={c.verification_status} needsReview={c.needs_review} lastVerifiedAt={c.last_verified_at} />
          <span className="flex items-center gap-1">
            <button
              type="button"
              onClick={onCompare}
              aria-pressed={picked}
              aria-label={picked ? `Remove ${c.name} from comparison` : `Add ${c.name} to comparison`}
              title={picked ? "Remove from comparison" : "Compare"}
              className={`flex h-10 w-10 items-center justify-center rounded-full border transition-colors ${
                picked ? "border-ink-900 bg-ink-900 text-white dark:border-avion-500 dark:bg-avion-600" : "border-slate-300 text-slate-600 hover:border-avion-400 hover:text-avion-700"
              }`}
            >
              <Icon name={picked ? "check" : "scale"} className="h-[18px] w-[18px]" />
            </button>
            <Link to={`/countries/${c.slug}`} className="whitespace-nowrap rounded-full px-3 py-2 text-sm font-semibold text-avion-700 hover:bg-avion-50">
              Open guide
            </Link>
          </span>
        </div>
      </div>
    </article>
  );
}

const dayOf = (iso: string) => new Date(`${iso}T00:00:00`).getDate();
const monthOf = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { month: "short" });

/** The open scholarships whose deadlines come first, as a row of dates. */
function ClosingSoon({ items }: { items: Scholarship[] | null }) {
  if (items && items.length === 0) return null;
  return (
    <section aria-labelledby="h-closing" className="bb-panel">
      <div className="bb-band" data-tone="gold">
        <h2 id="h-closing">Scholarships closing soon</h2>
        <Link to="/scholarships" className="bb-band-link">All scholarships</Link>
      </div>
      <ol className="flex snap-x gap-3 overflow-x-auto p-4 sm:p-5">
        {(items ?? Array.from({ length: 4 }, () => null)).map((s, i) => (
          <li key={s?.id ?? i} className="w-[15.5rem] shrink-0 snap-start">
            {s ? (
              <Link to={`/scholarships/${s.id}`} className="flex h-full items-start gap-3 rounded-xl border border-slate-200 p-3 transition-colors hover:border-gold-400 hover:bg-gold-50/40">
                <span className={`flex w-12 shrink-0 flex-col items-center rounded-lg py-1.5 ${(s.days_until_close ?? 99) <= 14 ? "bg-coral-50 text-coral-700" : "bg-avion-50 text-avion-800"}`}>
                  <span className="font-display text-xl font-semibold leading-none">{dayOf(s.closing_date)}</span>
                  <span className="mt-0.5 text-[11px] font-semibold">{monthOf(s.closing_date)}</span>
                </span>
                <span className="min-w-0">
                  <span className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900">{s.name}</span>
                  <span className="mt-1 block truncate text-xs text-slate-500">{FLAGS[s.country] ?? "🌍"} {s.country}</span>
                </span>
              </Link>
            ) : (
              <div className="bb-skeleton h-[74px] rounded-xl" />
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
