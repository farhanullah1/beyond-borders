import { AnimatePresence, motion } from "framer-motion";
import { Flag } from "../components/ui/Flag";
import { UniversityMark } from "./UniversitiesPage";
import { lazy, Suspense, useEffect, useMemo, useState, type CSSProperties, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api, type Country, type Professor, type Scholarship, type University, type User } from "../api/client";
import { HeadingButton, SectionHeading } from "../components/ui/Heading";
import { Icon } from "../components/ui/Icon";
import { CardSkeleton, Stagger, StaggerItem } from "../components/ui/Motion";
import { FLAGS } from "../lib/countryMeta";

const Globe = lazy(() => import("../components/Globe").then((m) => ({ default: m.Globe })));

// "Search and compare": the homepage puts the main job first. Find a scholarship you can
// apply for, see what closes next, compare, then choose a country.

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

const DAY = 86_400_000;
const dayOf = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`);
const fmtDate = (iso: string) => dayOf(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const fmtLong = (iso: string) => dayOf(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
/** "DAAD Study Scholarships - Master Studies for All..." -> "DAAD Study Scholarships". */
export const shortName = (name: string) => name.split(/\s+[-–]\s+|\s+\(/)[0].trim();
/** "EUR 1,181 / month (Master's), EUR 1,700 / month (PhD)" -> "EUR 1,181 a month". */
const stipendShort = (s: string | null) => {
  const first = s?.split(/\s\(|\s\||;|,\s(?=[A-Za-z€$£])/)[0].trim();
  return first ? first.replace(/\s*\/\s*month/i, " a month") : null;
};
const flagOf = (country: string) => FLAGS[country] ?? "🌍";
const degreeText = (d: string) => d.split("/").map((x) => (x === "Master" ? "Master's" : x === "Bachelor" ? "Bachelor's" : x)).join(", ");
const daysLabel = (days: number) => (days <= 0 ? "Closes today" : days === 1 ? "1 day left" : `${days} days left`);
const moneyRange = (min: number | null, max: number | null) => {
  if (min == null && max == null) return "Not listed";
  if (min == null || max == null || min === max) return usd(min ?? max);
  return `$${min.toLocaleString("en-US")}–${max.toLocaleString("en-US")}`;
};
const byClosing = (a: Scholarship, b: Scholarship) => a.closing_date.localeCompare(b.closing_date);

export function ExplorePage({ user }: { user?: User | null }) {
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
  const [scholarships, setScholarships] = useState<Scholarship[] | null>(null);
  const [filterCountries, setFilterCountries] = useState<string[]>([]);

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
    // Open and upcoming scholarships (the list already leaves out closed ones).
    api.listScholarships({}).then((r) => setScholarships(r.data)).catch(() => setScholarships([]));
    api.getScholarshipFilters().then((r) => setFilterCountries(r.countries)).catch(() => undefined);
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

  const open = useMemo(() => (scholarships ?? []).filter((s) => s.timeline_status === "Open").sort(byClosing), [scholarships]);
  const schByCountry = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of scholarships ?? []) m.set(s.country, (m.get(s.country) ?? 0) + 1);
    return m;
  }, [scholarships]);
  const totalUnis = allCountries.reduce((n, c) => n + (c.universities_count ?? 0), 0);

  const activeFilters = [
    applied.max_tuition && `Tuition up to ${usd(Number(applied.max_tuition))}`,
    applied.max_living && `Living up to ${usd(Number(applied.max_living))} a month`,
    applied.sort !== "name" && SORT_OPTIONS.find((s) => s.value === applied.sort)?.label,
  ].filter(Boolean) as string[];

  // Professors stay hidden until some have been added, so nobody lands on an empty list.
  const [anyProfs, setAnyProfs] = useState(false);
  useEffect(() => {
    api.listProfessors({}).then((r) => setAnyProfs(r.data.length > 0)).catch(() => setAnyProfs(false));
  }, []);
  const show = (t: Tab) => (t !== "professors" || anyProfs) && (tab === "all" || tab === t);
  // Blank (not 0) while a list is still loading.
  const counts = useMemo(() => ({ countries: countries?.length ?? "", universities: unis?.length ?? "", professors: profs?.length ?? "" }), [countries, unis, profs]);
  const selectClass = "min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-avion-500 focus:outline-none focus:ring-4 focus:ring-avion-100";

  return (
    <div>
      <Hero
        next={open[0] ?? null}
        counts={scholarships && allCountries.length ? { scholarships: scholarships.length, universities: totalUnis, countries: allCountries.length } : null}
        filterCountries={filterCountries}
        countries={allCountries}
      />

      <Deadlines items={scholarships === null ? null : [...scholarships].sort(byClosing)} total={scholarships?.length ?? 0} />

      <CompareScholarships items={scholarships} />

      {/* Choose where to study: search countries, universities and professors. */}
      <section className="py-16 md:py-20" aria-labelledby="h-where" id="where">
        <div>
          <div className="min-w-0 space-y-6">
            <SectionHeading
              id="h-where"
              tone="sky"
              icon="globe"
              title="Choose where to study"
              sub="Yearly tuition and monthly living costs in US dollars. Tick up to three countries to compare them."
              action={<HeadingButton to="/compare" tone="sky">Compare countries</HeadingButton>}
            />
            <form onSubmit={onSearch} className="flex items-center gap-2" role="search">
              <div className="group relative flex-1">
                <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400 group-focus-within:text-avion-600" />
                <label htmlFor="explore-q" className="sr-only">Search countries and universities</label>
                <input
                  id="explore-q"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search countries and universities"
                  className="h-14 w-full rounded-2xl border border-slate-300 bg-white pl-12 pr-12 text-base text-slate-900 focus:border-avion-500 focus:outline-none focus:ring-4 focus:ring-avion-100"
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
                  filtersOpen || activeFilters.length ? "border-gold-400 bg-gold-400 text-ink-950" : "border-slate-300 bg-white text-ink-800 hover:border-avion-400"
                }`}
              >
                <Icon name="filter" className="h-6 w-6" strokeWidth={2} />
                {activeFilters.length > 0 && !filtersOpen && (
                  <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-stamp-600 text-[11px] font-bold text-white ring-2 ring-white">{activeFilters.length}</span>
                )}
              </button>
            </form>

            <AnimatePresence initial={false}>
              {filtersOpen && (
                <motion.div id="explore-filters" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
                  <div className="bb-card grid gap-3 p-4 sm:grid-cols-3">
                    <div>
                      <label htmlFor="f-tuition" className="mb-1 block text-sm font-semibold text-slate-700">Tuition</label>
                      <select id="f-tuition" value={draft.max_tuition} onChange={(e) => setDraft({ ...draft, max_tuition: e.target.value })} className={selectClass}>
                        <option value="">Any tuition</option>
                        {TUITION_OPTIONS.map((t) => (
                          <option key={t} value={t}>{t === 0 ? "Free (no tuition)" : `Up to ${usd(t)} a year`}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="f-living" className="mb-1 block text-sm font-semibold text-slate-700">Living costs</label>
                      <select id="f-living" value={draft.max_living} onChange={(e) => setDraft({ ...draft, max_living: e.target.value })} className={selectClass}>
                        <option value="">Any living cost</option>
                        {LIVING_OPTIONS.map((t) => (
                          <option key={t} value={t}>Up to {usd(t)} a month</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="f-sort" className="mb-1 block text-sm font-semibold text-slate-700">Sort by</label>
                      <select id="f-sort" value={draft.sort} onChange={(e) => setDraft({ ...draft, sort: e.target.value })} className={selectClass}>
                        {SORT_OPTIONS.map((s) => (
                          <option key={s.value} value={s.value}>{s.label}</option>
                        ))}
                      </select>
                    </div>
                    <div className="flex gap-2 sm:col-span-3">
                      <button type="button" onClick={applyFilters} className="bb-btn bb-btn-primary flex-1">Show results</button>
                      <button
                        type="button"
                        onClick={() => {
                          const reset = { max_tuition: "", max_living: "", sort: "name" };
                          setDraft(reset);
                          set(reset);
                          setFiltersOpen(false);
                        }}
                        className="bb-btn bb-btn-white"
                      >
                        Clear filters
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {activeFilters.length > 0 && !filtersOpen && (
              <div className="flex flex-wrap gap-2">
                {activeFilters.map((f) => (
                  <span key={f} className="rounded-full border border-gold-300 bg-gold-50 px-3 py-1 text-xs font-bold text-gold-800">{f}</span>
                ))}
              </div>
            )}

            <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Show">
              {TABS.filter((t) => t.key !== "professors" || anyProfs).map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.key}
                  onClick={() => set({ tab: t.key })}
                  className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-4 text-sm font-bold transition-colors ${
                    tab === t.key ? "bg-ink-900 text-white dark:bg-avion-600" : "border border-slate-300 bg-white text-slate-700 hover:border-avion-400"
                  }`}
                >
                  {t.label}
                  {t.key !== "all" && <span className={`tabular-nums ${tab === t.key ? "text-white/70" : "text-slate-400"}`}>{counts[t.key]}</span>}
                </button>
              ))}
            </div>
          </div>

        </div>

        <div className="mt-8 space-y-10">
          {show("countries") && (
            <div aria-label="Countries">
              {tab === "all" && (
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h3 className="text-lg font-extrabold text-ink-900">Countries <span className="font-semibold text-slate-400 tabular-nums">{countries?.length ?? ""}</span></h3>
                  {(countries?.length ?? 0) > 8 && <HeadingButton onClick={() => set({ tab: "countries" })} tone="sky">All {countries?.length} countries</HeadingButton>}
                </div>
              )}
              {countries === null ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <CardSkeleton key={i} lines={2} />)}</div>
              ) : countries.length === 0 ? (
                <Empty text="No countries match. Try a different search or clear the filters." />
              ) : (
                <Stagger className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {(tab === "all" ? countries.slice(0, 8) : countries).map((c) => (
                    <StaggerItem key={c.id}>
                      <CountryTile
                        c={c}
                        scholarships={schByCountry.get(c.name) ?? 0}
                        picked={compare.includes(c.slug)}
                        onCompare={() => setCompare((list) => (list.includes(c.slug) ? list.filter((x) => x !== c.slug) : list.length >= 3 ? list : [...list, c.slug]))}
                      />
                    </StaggerItem>
                  ))}
                </Stagger>
              )}
            </div>
          )}

          {show("universities") && (
            <div aria-label="Universities">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h3 className="text-lg font-extrabold text-ink-900">Universities <span className="font-semibold text-slate-400 tabular-nums">{unis?.length ?? ""}</span></h3>
                <HeadingButton to="/universities" tone="sky">All universities</HeadingButton>
              </div>
              {unis === null ? (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <CardSkeleton key={i} lines={1} />)}</div>
              ) : unis.length === 0 ? (
                <Empty text="No universities match your search." />
              ) : (
                <Stagger className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {(tab === "all" ? unis.slice(0, 6) : unis).map((u) => (
                    <StaggerItem key={u.id}>
                      <Link to={`/universities/${u.id}`} className="bb-card bb-lift flex h-full items-center gap-3 p-3.5">
                        <UniversityMark name={u.name} initials={u.initials} website={u.official_website} />
                        <span className="min-w-0">
                          <span className="block truncate font-bold text-slate-900">{u.name}</span>
                          <span className="block truncate text-xs text-slate-500">{[u.city, u.country].filter(Boolean).join(", ")}</span>
                        </span>
                      </Link>
                    </StaggerItem>
                  ))}
                </Stagger>
              )}
            </div>
          )}

          {show("professors") && (
            <div aria-label="Professors">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h3 className="text-lg font-extrabold text-ink-900">Professors <span className="font-semibold text-slate-400 tabular-nums">{profs?.length ?? ""}</span></h3>
                <HeadingButton to="/professors" tone="green">Find a supervisor</HeadingButton>
              </div>
              {profs === null ? (
                <div className="grid gap-3 sm:grid-cols-2">{[0, 1].map((i) => <CardSkeleton key={i} lines={2} />)}</div>
              ) : profs.length === 0 ? (
                <Empty text="No professors listed yet. Admins can add verified professors from the admin console." />
              ) : (
                <Stagger className="grid gap-3 sm:grid-cols-2">
                  {(tab === "all" ? profs.slice(0, 4) : profs).map((p) => (
                    <StaggerItem key={p.id}>
                      <Link to={`/professors/${p.id}`} className="bb-card bb-lift block h-full p-4">
                        <p className="font-bold text-slate-900">{p.name}</p>
                        <p className="text-xs text-slate-500">{p.university && <Flag emoji={flagOf(p.university.country)} className="mr-1.5" />}{[p.designation, p.department, p.university?.name].filter(Boolean).join(", ")}</p>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {p.research_areas.slice(0, 3).map((r) => (
                            <span key={r.id} className="rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-800">{r.field_name}</span>
                          ))}
                        </div>
                      </Link>
                    </StaggerItem>
                  ))}
                </Stagger>
              )}
            </div>
          )}
        </div>
      </section>

      <Steps signedIn={Boolean(user)} />

      <AssistantBand items={open} />

      {/* Floating compare bar */}
      <AnimatePresence>
        {compare.length > 0 && (
          <motion.div initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }} className="fixed inset-x-4 bottom-20 z-40 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl bg-ink-900 p-3 pl-5 text-white shadow-float lg:bottom-6">
            <span className="text-sm font-semibold">{compare.length} of 3 chosen{compare.length < 2 && <span className="text-white/60">, pick one more</span>}</span>
            <span className="flex gap-2">
              <button type="button" onClick={() => setCompare([])} className="min-h-[40px] rounded-lg px-3 text-sm text-white/70 hover:text-white">Clear</button>
              <button type="button" disabled={compare.length < 2} onClick={() => navigate(`/compare?c=${compare.join(",")}`)} className="min-h-[40px] rounded-lg bg-avion-500 px-4 text-sm font-bold hover:bg-avion-400 disabled:opacity-40">
                Compare
              </button>
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ---------------------------------------------------------------- hero */

function Hero({ next, counts, filterCountries, countries }: { next: Scholarship | null; counts: { scholarships: number; universities: number; countries: number } | null; filterCountries: string[]; countries: Country[] }) {
  const navigate = useNavigate();
  const [kw, setKw] = useState("");
  const [country, setCountry] = useState("");
  const [degree, setDegree] = useState("");

  function find(e: FormEvent) {
    e.preventDefault();
    const p = new URLSearchParams();
    if (kw.trim()) p.set("q", kw.trim());
    if (country) p.set("country", country);
    if (degree) p.set("degree", degree);
    const qs = p.toString();
    navigate(`/scholarships${qs ? `?${qs}` : ""}`);
  }

  const chip =
    "inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#D3DDF0] bg-white px-4 text-sm font-semibold text-ink-900 transition-colors hover:border-avion-400 dark:border-white/15 dark:bg-white/5 dark:text-white";
  const field = "bb-search-field flex min-w-0 flex-col gap-0.5 px-4 py-2.5";
  const label = "text-[13px] font-bold text-ink-600 dark:text-[#9DB0D1]";
  const control = "bb-bare min-w-0 border-0 bg-transparent p-0 py-1 text-[17px] font-semibold text-ink-900 placeholder:text-ink-400 focus:outline-none focus:ring-0 dark:text-white";

  return (
    <section className="bb-bleed bb-hero-a -mt-6 md:-mt-10" aria-labelledby="h-hero">
      <div className="bb-wrap flex flex-col gap-8 pb-14 pt-12 md:pb-16 md:pt-16">
        <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-10">
          <div className="min-w-0">
            <h1 id="h-hero" className="max-w-[720px] text-[2.6rem] font-extrabold leading-[1.04] tracking-[-0.035em] text-ink-900 [text-wrap:balance] dark:text-white sm:text-5xl lg:text-[3.6rem]">
              Find scholarships you can actually apply for.
            </h1>
            <p className="mt-5 max-w-[600px] text-lg leading-relaxed text-ink-600 dark:text-[#C3D0E6] md:text-[19px]">
              {counts
                ? `${counts.scholarships} scholarships, ${counts.universities} universities and visa steps for ${counts.countries} countries, for students from Pakistan.`
                : "Scholarships, universities and visa steps, for students from Pakistan."}
            </p>
            {/* On phones the next deadline is the first thing in "What closes next", just below. */}
            {next && <div className="mt-7 hidden lg:block"><NextCard s={next} /></div>}
          </div>
          <div className="relative mx-auto w-full max-w-[230px] sm:max-w-[340px] lg:max-w-[440px]">
            <div className="bb-globe-glow pointer-events-none absolute -inset-[10%] rounded-full" aria-hidden="true" />
            <Suspense fallback={<div className="aspect-square w-full rounded-full bg-avion-50 dark:bg-white/5" />}>
              <Globe countries={countries} size={440} className="relative mx-auto" />
            </Suspense>
            <p className="relative mt-1 text-center text-xs text-slate-500 dark:text-[#9DB0D1]">Drag the globe. Tap a country to open its guide.</p>
          </div>
        </div>

        <form role="search" aria-label="Search scholarships" onSubmit={find} className="bb-search flex flex-col gap-1 rounded-[20px] p-2 md:flex-row md:items-stretch">
          <label className={`${field} md:flex-[2_1_280px]`}>
            <span className={label}>Search</span>
            <input value={kw} onChange={(e) => setKw(e.target.value)} placeholder="Scholarship, university or country" className={control} />
          </label>
          <label className={`${field} md:flex-[1_1_200px]`}>
            <span className={label}>Country</span>
            <select value={country} onChange={(e) => setCountry(e.target.value)} className={control}>
              <option value="">Any country</option>
              {filterCountries.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className={`${field} md:flex-[1_1_170px]`}>
            <span className={label}>Degree</span>
            <select value={degree} onChange={(e) => setDegree(e.target.value)} className={control}>
              <option value="">Any degree</option>
              <option value="Bachelor">Bachelor's</option>
              <option value="Master">Master's</option>
              <option value="PhD">PhD</option>
            </select>
          </label>
          <button type="submit" className="bb-btn bb-btn-primary !min-h-[60px] !rounded-[14px] !px-8 !text-[17px]">
            <Icon name="search" className="h-5 w-5" strokeWidth={2.4} />
            Search
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="pr-1 text-sm font-bold text-ink-600 dark:text-[#9DB0D1]">Try:</span>
          <Link to="/scholarships?category=Fully%20funded" className={chip}>Fully funded</Link>
          <Link to="/scholarships?country=Germany&degree=Master" className={chip}>Master's in Germany</Link>
          <Link to="/scholarships?degree=PhD" className={chip}>PhD</Link>
          <Link to="/scholarships?category=Partially%20funded" className={chip}>Partly funded</Link>
          <Link to={`/assistant?q=${encodeURIComponent("Which scholarships don't need IELTS?")}`} className={chip}>
            <Icon name="chat" className="h-4 w-4 text-avion-600" strokeWidth={2.2} /> Which need no IELTS?
          </Link>
        </div>
      </div>
    </section>
  );
}

function NextCard({ s }: { s: Scholarship }) {
  const stipend = stipendShort(s.monthly_stipend);
  const days = s.days_until_close;
  return (
    <Link
      to={`/scholarships/${s.id}`}
      className="flex w-full max-w-[380px] flex-none flex-col gap-3.5 rounded-[18px] border border-[#D3DDF0] bg-white p-5 transition-colors hover:border-avion-300 dark:border-white/15 dark:bg-[#132242] sm:w-[360px]"
    >
      <span className="flex items-center justify-between gap-3">
        <span className="text-sm font-bold text-ink-600 dark:text-[#9DB0D1]">Next to close</span>
        {days != null && (
          <span className={`rounded-full px-2.5 py-1 text-[13px] font-bold ${days <= 21 ? "bg-red-50 text-red-700" : "bg-avion-50 text-avion-700"}`}>{daysLabel(days)}</span>
        )}
      </span>
      <span className="flex items-center gap-3.5">
        <Flag emoji={flagOf(s.country)} className="text-[30px] leading-none" />
        <span className="min-w-0">
          <span className="block text-lg font-extrabold leading-tight text-ink-900 dark:text-white">{shortName(s.name)}</span>
          <span className="block text-sm text-ink-600 dark:text-[#9DB0D1]">{s.country}, {degreeText(s.degree_level)}</span>
        </span>
      </span>
      <span className="grid grid-cols-2 gap-2.5">
        <span className="rounded-xl bg-[#F2F6FD] px-3.5 py-2.5 dark:bg-white/5">
          <span className="block text-[13px] font-semibold text-ink-600 dark:text-[#9DB0D1]">{stipend ? "Allowance" : "Funding"}</span>
          <span className="block text-base font-extrabold text-ink-900 dark:text-white">{stipend ?? s.scholarship_category}</span>
        </span>
        <span className="rounded-xl bg-[#F2F6FD] px-3.5 py-2.5 dark:bg-white/5">
          <span className="block text-[13px] font-semibold text-ink-600 dark:text-[#9DB0D1]">Closes</span>
          <span className="block text-base font-extrabold text-ink-900 dark:text-white">{fmtDate(s.closing_date)}</span>
        </span>
      </span>
      <span className="text-[15px] font-bold text-avion-700 dark:text-[#9CB8FF]">See what it covers</span>
    </Link>
  );
}

/* ---------------------------------------------------------------- what closes next */

function Deadlines({ items, total }: { items: Scholarship[] | null; total: number }) {
  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  // The next three months that have deadlines, within about five months.
  const groups = useMemo(() => {
    const out: { key: string; label: string; items: Scholarship[] }[] = [];
    for (const s of items ?? []) {
      const d = dayOf(s.closing_date);
      if (d < today || d.getTime() - today.getTime() > 160 * DAY) continue;
      const key = s.closing_date.slice(0, 7);
      let g = out.find((x) => x.key === key);
      if (!g) {
        if (out.length === 3) continue;
        g = { key, label: d.toLocaleDateString("en-GB", { month: "long", year: "numeric" }), items: [] };
        out.push(g);
      }
      g.items.push(s);
    }
    return out;
  }, [items, today]);

  if (items && groups.length === 0) return null;

  const last = groups[groups.length - 1];
  const end = last ? new Date(Number(last.key.slice(0, 4)), Number(last.key.slice(5, 7)), 0) : today;
  const span = Math.max(DAY, end.getTime() - today.getTime());
  const pos = (d: Date) => Math.min(100, Math.max(0, ((d.getTime() - today.getTime()) / span) * 100));
  const dots = new Map<string, { at: number; count: number; urgent: boolean }>();
  for (const g of groups) {
    for (const s of g.items) {
      const dot = dots.get(s.closing_date) ?? { at: pos(dayOf(s.closing_date)), count: 0, urgent: s.timeline_status === "Open" && (s.days_until_close ?? 99) <= 21 };
      dot.count += 1;
      dots.set(s.closing_date, dot);
    }
  }
  const months: { at: number; label: string }[] = [];
  for (let m = new Date(today.getFullYear(), today.getMonth() + 1, 1); m <= end; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
    months.push({ at: pos(m), label: m.toLocaleDateString("en-GB", { month: "short" }) });
  }
  const firstUrgent = [...dots.values()].find((d) => d.urgent);

  return (
    <section className="py-16 md:py-20" aria-labelledby="h-next">
      <SectionHeading
        id="h-next"
        tone="red"
        icon="clock"
        title="What closes next"
        sub={last ? `Scholarship rounds between now and the end of ${end.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}.` : "Scholarship rounds coming up in the next few months."}
        action={<HeadingButton to="/scholarships" tone="red">All {total || ""} scholarships</HeadingButton>}
      />

      {items === null ? (
        <div className="mt-8 grid gap-6 md:grid-cols-3">{[0, 1, 2].map((i) => <CardSkeleton key={i} lines={3} />)}</div>
      ) : (
        <>
          <div aria-hidden="true" className="relative mt-10 h-[60px]">
            <div className="absolute inset-x-0 top-[27px] h-[3px] rounded bg-ink-200 dark:bg-white/15" />
            {firstUrgent && <div className="absolute left-0 top-[27px] h-[3px] rounded bg-stamp-500" style={{ width: `${firstUrgent.at}%` }} />}
            <span className="absolute left-0 top-0 text-xs font-bold text-ink-600 dark:text-[#9DB0D1]">Today, {today.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
            <div className="absolute left-0 top-[21px] h-[15px] w-[15px] rounded-full bg-ink-900 dark:bg-white" />
            {months.map((m) => (
              <span key={m.label} className="absolute top-[24px] h-[9px] w-[2px] bg-ink-300 dark:bg-white/25" style={{ left: `${m.at}%` }}>
                <span className="absolute left-[6px] top-[16px] text-xs font-bold text-ink-600 dark:text-[#9DB0D1]">{m.label}</span>
              </span>
            ))}
            {[...dots.values()].map((d, i) =>
              d.count > 1 ? (
                <span key={i} className="absolute top-[17px] flex h-[23px] w-[23px] items-center justify-center rounded-full bg-avion-600 text-xs font-extrabold text-white" style={{ left: `${d.at}%`, marginLeft: -11 }}>
                  {d.count}
                </span>
              ) : (
                <span key={i} className={`bb-ruler-dot ${d.urgent ? "!bg-stamp-500" : ""}`} style={{ left: `${d.at}%`, ...(d.at > 99 ? { marginLeft: -13 } : {}) } as CSSProperties} />
              )
            )}
          </div>

          <div className="mt-6 grid gap-x-10 gap-y-8 md:grid-cols-3">
            {groups.map((g) => (
              <div key={g.key} className="flex flex-col">
                <div className="flex items-baseline justify-between border-b-2 border-ink-900 pb-3 dark:border-white">
                  <h3 className="text-[19px] font-extrabold text-ink-900 dark:text-white">{g.label}</h3>
                  <span className="text-sm font-semibold text-ink-600 dark:text-[#9DB0D1]">{g.items.length} {g.items.length === 1 ? "deadline" : "deadlines"}</span>
                </div>
                {g.items.slice(0, 6).map((s) => {
                  const urgent = s.timeline_status === "Open" && (s.days_until_close ?? 99) <= 21;
                  return (
                    <Link key={s.id} to={`/scholarships/${s.id}`} className="group flex items-center gap-4 border-b border-ink-200 py-3.5 dark:border-white/10">
                      <span className={`w-10 shrink-0 text-[28px] font-extrabold leading-none tracking-[-0.03em] ${urgent ? "text-stamp-600 dark:text-[#FF9C8C]" : "text-avion-600 dark:text-[#9CB8FF]"}`}>
                        {dayOf(s.closing_date).getDate()}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-bold leading-snug text-ink-900 group-hover:text-avion-700 dark:text-white">{shortName(s.name)}</span>
                        <span className="block text-sm text-ink-600 dark:text-[#9DB0D1]">
                          {s.country}
                          {s.timeline_status === "Upcoming" && <span className="font-semibold text-pine-700 dark:text-[#6FE3B6]">, opens {dayOf(s.opening_date).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>}
                        </span>
                      </span>
                      {urgent && s.timeline_status === "Open" && s.days_until_close != null && (
                        <span className="shrink-0 rounded-full bg-red-50 px-2.5 py-1 text-xs font-bold text-red-700">{daysLabel(s.days_until_close)}</span>
                      )}
                    </Link>
                  );
                })}
                {g.items.length > 6 && (
                  <Link to="/scholarships" className="py-3 text-sm font-bold text-avion-700">{g.items.length - 6} more this month</Link>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

/* ---------------------------------------------------------------- compare */

const COMPARE_ROWS: { label: string; value: (s: Scholarship) => string; strong?: boolean }[] = [
  { label: "Monthly stipend", value: (s) => s.monthly_stipend || "Not listed", strong: true },
  { label: "Tuition", value: (s) => s.tuition_fee_coverage || "Not listed" },
  { label: "Housing", value: (s) => s.accommodation_support || "Not listed" },
  { label: "English test", value: (s) => s.eligibility?.english_requirement_type || "Not listed" },
  {
    label: "Minimum CGPA",
    value: (s) => {
      const g = s.eligibility?.min_cgpa;
      return g == null ? "No minimum listed" : Number.isInteger(g) ? g.toFixed(1) : String(g);
    },
  },
  { label: "Degree", value: (s) => degreeText(s.degree_level) },
  { label: "Closes", value: (s) => fmtDate(s.closing_date), strong: true },
];

function CompareScholarships({ items }: { items: Scholarship[] | null }) {
  const choices = useMemo(() => [...(items ?? [])].sort((a, b) => shortName(a.name).localeCompare(shortName(b.name))), [items]);
  const defaults = useMemo(() => {
    const open = (items ?? []).filter((s) => s.timeline_status === "Open").sort(byClosing);
    const funded = open.filter((s) => /fully|government/i.test(s.scholarship_category));
    return [...funded, ...open.filter((s) => !funded.includes(s)), ...(items ?? [])].slice(0, 3).map((s) => s.id);
  }, [items]);
  const [picked, setPicked] = useState<number[] | null>(null);
  const ids = picked ?? defaults;
  const cols = ids.map((id) => choices.find((s) => s.id === id)).filter(Boolean) as Scholarship[];

  if (items && items.length < 2) return null;

  return (
    <section className="bb-bleed bb-wash py-16 md:py-20" aria-labelledby="h-compare">
      <div className="bb-wrap">
        <SectionHeading
          id="h-compare"
          tone="blue"
          icon="scale"
          title="Compare before you apply"
          sub="Pick any three scholarships to see them side by side."
          action={<HeadingButton to="/scholarships" tone="blue">Browse scholarships</HeadingButton>}
        />
        {items === null ? (
          <div className="mt-8"><CardSkeleton lines={5} /></div>
        ) : (
          <div className="relative mt-8 overflow-x-auto rounded-2xl border border-[#D3DDF0] bg-white dark:border-white/15 dark:bg-[#132242]">
            <table className="w-full min-w-[780px] border-separate border-spacing-0 text-[15px] leading-relaxed">
              <thead>
                <tr>
                  <th scope="col" className="w-[22%] border-b border-ink-200 bg-[#FAFBFE] px-5 py-4 text-left align-middle text-[13px] font-bold text-ink-600 dark:border-white/10 dark:bg-white/5 dark:text-[#9DB0D1]">
                    Scholarship
                  </th>
                  {cols.map((s, i) => (
                    <th key={i} scope="col" className="w-[26%] border-b border-ink-200 bg-[#FAFBFE] px-5 py-4 text-left align-top dark:border-white/10 dark:bg-white/5">
                      <div className="flex items-start gap-3">
                        <Flag emoji={flagOf(s.country)} className="mt-1 text-[22px] leading-none" />
                        <div className="min-w-0 flex-1">
                          <span className="block text-base font-extrabold leading-snug text-ink-900 dark:text-white">{shortName(s.name)}</span>
                          <span className="block text-[13px] font-semibold text-ink-600 dark:text-[#9DB0D1]">{s.country}</span>
                          <label className="relative mt-2 inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#D3DDF0] bg-white px-2.5 py-1 text-[13px] font-bold text-avion-700 focus-within:ring-2 focus-within:ring-avion-300 dark:border-white/15 dark:bg-transparent dark:text-[#9CB8FF]">
                            Change
                            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                            <select
                              value={s.id}
                              aria-label={`Change scholarship ${i + 1}`}
                              onChange={(e) => {
                                const next = [...ids];
                                next[i] = Number(e.target.value);
                                setPicked(next);
                              }}
                              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                            >
                              {choices.map((c) => (
                                <option key={c.id} value={c.id}>{shortName(c.name)}</option>
                              ))}
                            </select>
                          </label>
                        </div>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {COMPARE_ROWS.map((row, r) => (
                  <tr key={row.label}>
                    <th scope="row" className={`px-5 py-4 text-left align-top text-sm font-bold text-ink-600 dark:text-[#9DB0D1] ${r < COMPARE_ROWS.length - 1 ? "border-b border-ink-200 dark:border-white/10" : ""}`}>
                      {row.label}
                    </th>
                    {cols.map((s, i) => (
                      <td key={i} className={`px-5 py-4 align-top text-ink-900 dark:text-[#DCE5F5] ${row.strong ? "font-bold" : ""} ${r < COMPARE_ROWS.length - 1 ? "border-b border-ink-200 dark:border-white/10" : ""}`}>
                        {row.value(s)}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <th scope="row" className="border-t border-ink-200 px-5 py-4 dark:border-white/10"><span className="sr-only">Details</span></th>
                  {cols.map((s, i) => (
                    <td key={i} className="border-t border-ink-200 px-5 py-4 dark:border-white/10">
                      <Link to={`/scholarships/${s.id}`} className="bb-btn bb-btn-outline !min-h-[42px] !px-4 !text-sm">View details</Link>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- countries */

function CountryTile({ c, scholarships, picked, onCompare }: { c: Country; scholarships: number; picked: boolean; onCompare: () => void }) {
  return (
    <article className="flex h-full flex-col gap-3.5 rounded-2xl border border-ink-200 bg-white p-5 transition-[border-color,box-shadow] duration-200 hover:border-avion-300 hover:shadow-card">
      <Link to={`/countries/${c.slug}`} className="flex items-center gap-3">
        <Flag emoji={c.flag_emoji ?? flagOf(c.name)} className="text-[26px] leading-none" />
        <span className="text-lg font-extrabold text-ink-900">{c.name}</span>
      </Link>
      <dl className="space-y-1 text-sm text-ink-600">
        <div>
          <dt className="sr-only">Tuition</dt>
          <dd><strong className="font-bold text-ink-900">{c.tuition_min_usd === 0 && c.tuition_max_usd === 0 ? "Free" : moneyRange(c.tuition_min_usd, c.tuition_max_usd)}</strong> tuition a year</dd>
        </div>
        <div>
          <dt className="sr-only">Living costs</dt>
          <dd><strong className="font-bold text-ink-900">{moneyRange(c.living_cost_monthly_min_usd, c.living_cost_monthly_max_usd)}</strong> living a month</dd>
        </div>
      </dl>
      <p className="text-[13px] font-bold text-avion-700">
        {scholarships} {scholarships === 1 ? "scholarship" : "scholarships"}, {c.universities_count} {c.universities_count === 1 ? "university" : "universities"}
      </p>
      <div className="mt-auto flex items-center justify-between gap-2 pt-1">
        <Link to={`/countries/${c.slug}`} className="rounded-lg py-2 text-sm font-bold text-ink-900 hover:text-avion-700">Open guide</Link>
        <button
          type="button"
          onClick={onCompare}
          aria-pressed={picked}
          aria-label={picked ? `Remove ${c.name} from comparison` : `Add ${c.name} to comparison`}
          title={picked ? "Remove from comparison" : "Compare"}
          className={`flex h-10 items-center gap-1.5 rounded-xl border px-3 text-[13px] font-bold transition-colors ${
            picked ? "border-ink-900 bg-ink-900 text-white dark:border-avion-500 dark:bg-avion-600" : "border-slate-300 text-slate-700 hover:border-avion-400 hover:text-avion-700"
          }`}
        >
          <Icon name={picked ? "check" : "scale"} className="h-4 w-4" />
          {picked ? "Added" : "Compare"}
        </button>
      </div>
    </article>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">{text}</p>;
}

/* ---------------------------------------------------------------- four steps */

function Steps({ signedIn }: { signedIn: boolean }) {
  const steps = [
    { title: "Pick a country and course", text: "Compare tuition, living costs and work rights after study.", to: "/compare", link: "Compare countries" },
    { title: "Check you are eligible", text: "Every scholarship lists the CGPA, degree and English test it asks for.", to: signedIn ? "/scholarships?view=matches" : "/scholarships", link: signedIn ? "See your matches" : "Browse scholarships" },
    { title: "Get your documents ready", text: "A checklist for transcripts, your SOP, recommendation letters and passport.", to: "/documents", link: "Open documents" },
    { title: "Apply, then get your visa", text: "Track each application and follow the visa guide for your country.", to: "/visa", link: "Visa guides" },
  ];
  return (
    <section className="bb-bleed bb-wash py-16 md:py-20" aria-labelledby="h-steps">
      <div className="bb-wrap">
        <SectionHeading id="h-steps" tone="green" icon="list" title="From first search to visa, in four steps" action={<HeadingButton to="/guides" tone="green">Open the guide</HeadingButton>} />
        <ol className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s.title} className="flex flex-col gap-3 rounded-2xl border-t-4 border-pine-600 bg-white p-6 dark:bg-[#132242]">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-pine-600 text-[17px] font-extrabold text-white">{i + 1}</span>
              <h3 className="text-lg font-extrabold text-ink-900 dark:text-white">{s.title}</h3>
              <p className="text-[15px] leading-relaxed text-ink-600 dark:text-[#9DB0D1]">{s.text}</p>
              <Link to={s.to} className="mt-auto text-sm font-bold text-pine-700 hover:underline dark:text-[#6FE3B6]">{s.link}</Link>
            </li>
          ))}
        </ol>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#D3DDF0] bg-white px-6 py-5 dark:border-white/15 dark:bg-[#132242]">
          <p className="max-w-[640px] text-[17px] font-semibold text-ink-900 dark:text-white">
            {signedIn ? "Your deadlines, documents and applications are waiting on your dashboard." : "Create a free account to track your applications, documents and deadlines in one place."}
          </p>
          <Link to={signedIn ? "/dashboard" : "/register"} className="bb-btn bb-btn-primary">{signedIn ? "Go to your dashboard" : "Create free account"}</Link>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- assistant */

const ASK = ["Which scholarships don't need IELTS?", "How much money do I need for a German student visa?", "Which country is cheapest to study in?"];

function AssistantBand({ items }: { items: Scholarship[] }) {
  const ex = items.find((s) => /fully/i.test(s.scholarship_category) && s.monthly_stipend) ?? items[0];
  const site = (() => {
    try {
      return ex ? new URL(ex.official_application_url).hostname.replace(/^www\./, "") : null;
    } catch {
      return null;
    }
  })();
  const stipend = ex ? stipendShort(ex.monthly_stipend) : null;
  const english = ex?.eligibility?.english_requirement_type;

  return (
    <section
      className="bb-bleed -mb-6 bg-ink-900 py-16 text-white dark:border-t dark:border-white/10 dark:bg-[#08112A] md:-mb-10 md:py-20"
      aria-labelledby="h-ask"
      style={{ ["--bb-ink" as string]: "#FFFFFF", ["--bb-muted" as string]: "#C9D3E6" } as CSSProperties}
    >
      <div className="bb-wrap flex flex-wrap items-center gap-10 lg:gap-16">
        <div className="flex flex-[1_1_420px] flex-col items-start gap-6">
          <SectionHeading id="h-ask" tone="gold" icon="chat" title="Ask anything about studying abroad" sub="The assistant answers from Beyond Borders' scholarship, university and visa records, and links the official page so you can check." />
          <Link to="/assistant" className="bb-btn bb-btn-gold">Ask the assistant</Link>
        </div>
        <div className="flex min-w-0 flex-[1_1_460px] flex-col gap-3.5 rounded-[20px] bg-white p-5 text-ink-900 dark:bg-[#132242] dark:text-white">
          <div className="flex items-center gap-2.5 border-b border-ink-200 pb-3 dark:border-white/10">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-avion-600 text-white"><Icon name="chat" className="h-4 w-4" /></span>
            <span className="text-[15px] font-extrabold">Assistant</span>
          </div>
          {ex && (
            <>
              <p className="max-w-[85%] self-end rounded-2xl rounded-br-md bg-avion-600 px-4 py-3 text-[15px] font-semibold text-white">What is the deadline for {shortName(ex.name)}?</p>
              <div className="flex max-w-[92%] flex-col gap-2.5 self-start rounded-2xl rounded-bl-md bg-[#F2F6FD] px-4 py-3.5 text-[15px] leading-relaxed dark:bg-white/5">
                <span>
                  Applications for {shortName(ex.name)} close on <strong>{fmtLong(ex.closing_date)}</strong>.{stipend && <> The stipend is <strong>{stipend}</strong>.</>}
                </span>
                {english && <span>English test: {english}.</span>}
                {site && (
                  <a href={ex.official_application_url} target="_blank" rel="noopener noreferrer" className="self-start rounded-full border border-[#D3DDF0] bg-white px-2.5 py-1 text-[13px] font-bold text-avion-700 dark:border-white/15 dark:bg-transparent dark:text-[#9CB8FF]">
                    Official page: {site}
                  </a>
                )}
              </div>
            </>
          )}
          <div className="flex flex-wrap gap-2">
            {ASK.map((a) => (
              <Link key={a} to={`/assistant?q=${encodeURIComponent(a)}`} className="rounded-full border border-[#D3DDF0] px-3 py-2 text-[13px] font-semibold text-ink-800 hover:border-avion-400 dark:border-white/15 dark:text-[#DCE5F5]">
                {a}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
