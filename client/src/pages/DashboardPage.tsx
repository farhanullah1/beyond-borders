import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  api,
  type Application,
  type Country,
  type DocumentGuide,
  type Scholarship,
  type ScholarshipMatch,
  type StudentProfile,
  type TrackerMetrics,
  type User,
  type VisaSummary,
} from "../api/client";
import { HeadingButton } from "../components/ui/Heading";
import { Icon, type IconName } from "../components/ui/Icon";
import { shortName } from "./ExplorePage";

// "Personal planner": the student's year ahead, what they can apply for, their documents,
// deadlines and applications, in the dark area with the sidebar (see Layout).

interface DashboardPageProps {
  user: User;
  completionPercent: number;
}

interface Deadline {
  key: string;
  title: string;
  sub: string;
  date: string;
  days: number;
  to: string;
}

const DAY = 86_400_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayOf = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`);
const daysUntil = (iso: string) => Math.ceil((new Date(`${iso.slice(0, 10)}T23:59:59`).getTime() - Date.now()) / DAY);
const fmtDate = (iso: string) => dayOf(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const daysText = (d: number) => (d <= 0 ? "Today" : d === 1 ? "1 day left" : `${d} days left`);
/** Month numbers (0-11) named in text like "Roughly May-July (many deadlines mid-July)". */
const monthsIn = (text: string | null | undefined) =>
  [...(text ?? "").matchAll(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*/g)].map((m) => MONTHS.indexOf(m[1]));

const COLS = 11;

export function DashboardPage({ completionPercent }: DashboardPageProps) {
  const navigate = useNavigate();
  const [saved, setSaved] = useState<Scholarship[] | null>(null);
  const [apps, setApps] = useState<{ metrics: TrackerMetrics; data: Application[] } | null>(null);
  const [matches, setMatches] = useState<Array<Scholarship & { match: ScholarshipMatch }> | null>(null);
  const [docs, setDocs] = useState<DocumentGuide[] | null>(null);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [countries, setCountries] = useState<Country[]>([]);
  const [visas, setVisas] = useState<VisaSummary[]>([]);
  const [search, setSearch] = useState("");
  const [ask, setAsk] = useState("");

  useEffect(() => {
    api.getSavedScholarships().then((r) => setSaved(r.data)).catch(() => setSaved([]));
    api
      .getTracker()
      .then((r) => setApps({ metrics: r.metrics, data: r.data }))
      .catch(() => setApps({ metrics: { total: 0, in_progress: 0, submitted: 0, accepted: 0, urgent_deadlines: 0, missed_deadlines: 0 }, data: [] }));
    api.getScholarshipMatches().then((r) => setMatches(r.data)).catch(() => setMatches([]));
    api.listDocuments().then((r) => setDocs(r.data)).catch(() => setDocs([]));
    api.getProfile().then((r) => setProfile(r.profile)).catch(() => undefined);
    api.listCountries({}).then((r) => setCountries(r.data)).catch(() => undefined);
    api.listVisaGuides().then((r) => setVisas(r.data)).catch(() => undefined);
  }, []);

  const topMatches = useMemo(
    () => (matches ?? []).filter((m) => m.timeline_status !== "Closed").sort((a, b) => b.match.score - a.match.score).slice(0, 3),
    [matches]
  );

  const deadlines = useMemo<Deadline[]>(() => {
    const list: Deadline[] = [];
    for (const a of apps?.data ?? []) {
      if (a.application_deadline && !["Submitted", "Under Review", "Interview", "Accepted", "Rejected", "Withdrawn"].includes(a.status)) {
        list.push({ key: `a${a.id}`, title: a.university_name, sub: a.program_name, date: a.application_deadline, days: daysUntil(a.application_deadline), to: "/tracker" });
      }
    }
    const seen = new Set<number>();
    for (const s of [...(saved ?? []), ...topMatches]) {
      if (seen.has(s.id) || s.timeline_status !== "Open") continue;
      seen.add(s.id);
      list.push({ key: `s${s.id}`, title: shortName(s.name), sub: `Scholarship, ${s.country}`, date: s.closing_date, days: daysUntil(s.closing_date), to: `/scholarships/${s.id}` });
    }
    return list.filter((d) => d.days >= 0).sort((a, b) => a.days - b.days);
  }, [apps, saved, topMatches]);

  const docStats = useMemo(() => {
    const list = docs ?? [];
    const ready = list.filter((d) => d.progress?.status === "Ready");
    const rest = list.filter((d) => d.progress?.status !== "Ready").sort((a, b) => (a.progress?.status === "In progress" ? -1 : 0) - (b.progress?.status === "In progress" ? -1 : 0));
    return { total: list.length, ready, rest };
  }, [docs]);

  const destination = profile?.preferred_destination ?? null;
  const country = destination ? countries.find((c) => c.name.toLowerCase() === destination.toLowerCase()) ?? null : null;
  const visa = country ? visas.find((v) => v.country.toLowerCase() === country.name.toLowerCase()) ?? null : null;

  function onSearch(e: FormEvent) {
    e.preventDefault();
    navigate(`/scholarships${search.trim() ? `?q=${encodeURIComponent(search.trim())}` : ""}`);
  }
  function onAsk(e: FormEvent) {
    e.preventDefault();
    navigate(`/assistant${ask.trim() ? `?q=${encodeURIComponent(ask.trim())}` : ""}`);
  }

  const appRows = [...(apps?.data ?? [])]
    .sort((a, b) => (a.application_deadline ?? "9999").localeCompare(b.application_deadline ?? "9999"))
    .slice(0, 5);

  const askIdeas = country
    ? [`How long does the student visa for ${country.name} take?`, `Which scholarships can I apply for in ${country.name}?`]
    : ["Which scholarships match my profile?", "Which country is cheapest to study in?"];

  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-6">
      {/* Only the dashboard label, no greeting or email (feedback spec). */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[30px] font-extrabold text-[color:var(--app-text)]">Dashboard</h1>
        <div className="flex flex-[0_1_620px] flex-wrap items-center justify-end gap-2.5">
          <form onSubmit={onSearch} role="search" className="flex min-h-[46px] flex-[1_1_280px] items-center gap-2.5 rounded-xl border border-[color:var(--app-line)] bg-[color:var(--app-panel)] px-3.5">
            <Icon name="search" className="h-[18px] w-[18px] text-[color:var(--app-muted)]" strokeWidth={2.2} />
            <label htmlFor="dash-q" className="sr-only">Search scholarships</label>
            <input id="dash-q" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search scholarships" className="bb-bare min-w-0 flex-1 border-0 bg-transparent p-0 text-sm text-[color:var(--app-text)] placeholder:text-[color:var(--app-faint)] focus:outline-none focus:ring-0" />
          </form>
          <Link to="/assistant" className="flex min-h-[46px] items-center gap-2 rounded-xl bg-[color:var(--app-btn)] px-4 text-sm font-extrabold text-[color:var(--app-btn-text)] hover:bg-[color:var(--app-btn-hover)]">
            <Icon name="chat" className="h-4 w-4" strokeWidth={2.2} /> Ask the assistant
          </Link>
        </div>
      </div>

      {completionPercent < 100 && (
        <div className="bb-d-panel flex flex-wrap items-center justify-between gap-4 px-5 py-4">
          <p className="flex items-center gap-3 text-sm text-[color:var(--app-text-3)]">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FFC24D] text-sm font-extrabold text-[#0B1630]">{completionPercent}%</span>
            Finish your profile so matches can check your grades, subject and English score.
          </p>
          <Link to="/profile" className="flex min-h-[44px] items-center rounded-xl border border-[color:var(--app-line-strong)] px-4 text-sm font-bold text-[color:var(--app-text)] hover:bg-[color:var(--app-row-hover)]">Complete profile</Link>
        </div>
      )}

      <YearAhead country={country} visa={visa} deadlines={deadlines} docsLeft={docStats.rest.length} destination={destination} />

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {/* What the student can apply for, and why */}
        <section className="bb-d-panel flex flex-col gap-3.5 p-5 md:p-6" aria-labelledby="h-fit">
          <PanelHead id="h-fit" dot="#45D49E" title="You can apply for" link={{ to: "/scholarships?view=matches", label: "All matches" }} />
          {matches === null ? (
            <Loading rows={3} />
          ) : topMatches.length === 0 ? (
            <Empty icon="wallet" text="Complete your profile to see the scholarships that fit you." to="/profile" cta="Complete profile" />
          ) : (
            topMatches.map((m) => {
              const good = m.match.score >= 80;
              const check = !good && m.match.score >= 50;
              const reason = good ? m.match.met.slice(0, 2).join(". ") || m.match.needs_confirmation[0] : m.match.not_met[0] ?? m.match.needs_confirmation[0] ?? m.match.met[0];
              return (
                <Link key={m.id} to={`/scholarships/${m.id}`} className="bb-d-row flex flex-col gap-1.5 p-3.5 transition-colors hover:bg-[color:var(--app-row-hover)]">
                  <span className="flex items-start justify-between gap-3">
                    <span className="font-bold leading-snug text-[color:var(--app-text)]">{shortName(m.name)}</span>
                    <span className={`shrink-0 whitespace-nowrap text-xs font-extrabold ${good ? "text-[color:var(--app-good)]" : check ? "text-[color:var(--app-warn)]" : "text-[color:var(--app-muted)]"}`}>
                      {good ? "Good fit" : check ? "Check first" : "Unlikely"}
                    </span>
                  </span>
                  <span className="line-clamp-2 text-[13px] leading-relaxed text-[color:var(--app-muted)]">{reason}</span>
                </Link>
              );
            })
          )}
        </section>

        {/* Documents */}
        <section className="bb-d-panel flex flex-col gap-3.5 p-5 md:p-6" aria-labelledby="h-docs">
          <PanelHead id="h-docs" dot="#FFC24D" title="Documents" link={{ to: "/documents", label: "Open checklist" }} />
          {docs === null ? (
            <Loading rows={3} />
          ) : docStats.total === 0 ? (
            <Empty icon="file" text="Your document checklist will appear here." to="/documents" cta="Open documents" />
          ) : (
            <>
              <div className="flex items-center gap-4">
                <Ring done={docStats.ready.length} total={docStats.total} />
                <p className="text-sm leading-relaxed text-[color:var(--app-text-3)]">
                  {docStats.ready.length === docStats.total
                    ? "Every document is ready. Well done."
                    : `${docStats.ready.length} of ${docStats.total} documents are ready. ${docStats.rest[0] ? `Next: ${docStats.rest[0].title}.` : ""}`}
                </p>
              </div>
              <ul className="flex flex-col text-sm">
                {docStats.ready.length > 0 && (
                  <li className="flex justify-between gap-3 border-b border-[color:var(--app-line)] py-2">
                    <span className="min-w-0 truncate text-[color:var(--app-text-2)]">{docStats.ready.map((d) => d.title).join(", ")}</span>
                    <span className="shrink-0 font-bold text-[color:var(--app-good)]">Ready</span>
                  </li>
                )}
                {docStats.rest.slice(0, 3).map((d, i, arr) => (
                  <li key={d.doc_type} className={`flex justify-between gap-3 py-2 ${i < arr.length - 1 ? "border-b border-[color:var(--app-line)]" : ""}`}>
                    <span className="min-w-0 truncate text-[color:var(--app-text-2)]">{d.title}</span>
                    <span className={`shrink-0 font-bold ${d.progress?.status === "In progress" ? "text-[color:var(--app-warn)]" : "text-[color:var(--app-bad)]"}`}>{d.progress?.status ?? "Not started"}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        {/* Next deadlines */}
        <section className="bb-d-panel flex flex-col gap-3.5 p-5 md:col-span-2 md:p-6 xl:col-span-1" aria-labelledby="h-due">
          <PanelHead id="h-due" dot="#FF7A66" title="Next deadlines" link={{ to: "/tracker", label: "Applications" }} />
          {apps === null || saved === null || matches === null ? (
            <Loading rows={3} />
          ) : deadlines.length === 0 ? (
            <Empty icon="clock" text="No deadlines yet. Save a scholarship or add an application and countdowns appear here." to="/scholarships" cta="Find scholarships" />
          ) : (
            deadlines.slice(0, 3).map((d, i) => (
              <Link key={d.key} to={d.to} className="bb-d-row flex items-center gap-3.5 p-3 transition-colors hover:bg-[color:var(--app-row-hover)]">
                <span className={`flex h-[52px] w-[52px] shrink-0 flex-col items-center justify-center rounded-xl leading-none ${i === 0 && d.days <= 21 ? "bg-[#FF7A66] text-[#0B1630]" : "bg-[color:var(--app-chip)] text-[color:var(--app-text)]"}`}>
                  <span className="text-xl font-extrabold">{dayOf(d.date).getDate()}</span>
                  <span className="mt-0.5 text-[11px] font-extrabold">{MONTHS[dayOf(d.date).getMonth()]}</span>
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-bold text-[color:var(--app-text)]">{d.title}</span>
                  <span className={`block truncate text-[13px] ${d.days <= 21 ? "text-[color:var(--app-bad)]" : "text-[color:var(--app-muted)]"}`}>{daysText(d.days)}, {d.sub}</span>
                </span>
              </Link>
            ))
          )}
        </section>
      </div>

      <div className="flex flex-wrap items-stretch gap-5">
        {/* Applications */}
        <section className="bb-d-panel flex min-w-0 flex-[2_1_560px] flex-col gap-4 p-5 md:p-6" aria-labelledby="h-apps" data-tone="sky">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="h-apps" className="flex items-center gap-2.5 text-[17px] font-extrabold text-[color:var(--app-text)]">
              <span className="bb-d-dot bg-[#5AB0FF]" aria-hidden="true" /> Applications
              {apps && <span className="text-sm font-semibold text-[color:var(--app-muted)]">{apps.metrics.total}</span>}
            </h2>
            <HeadingButton to="/tracker" tone="sky">{apps?.data.length ? "Open tracker" : "Add application"}</HeadingButton>
          </div>
          {apps === null ? (
            <Loading rows={3} />
          ) : appRows.length === 0 ? (
            <Empty icon="list" text="No applications yet. Add the universities you are applying to and track every step." to="/tracker" cta="Add an application" />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[color:var(--app-line)]">
              <table className="w-full min-w-[640px] border-separate border-spacing-0 text-sm">
                <thead>
                  <tr className="text-left text-xs font-bold text-[color:var(--app-muted)]">
                    <th scope="col" className="w-[34%] border-b border-[color:var(--app-line)] bg-[color:var(--app-sunk)] px-4 py-3">Application</th>
                    <th scope="col" className="w-[19%] border-b border-[color:var(--app-line)] bg-[color:var(--app-sunk)] px-4 py-3">Status</th>
                    <th scope="col" className="w-[31%] border-b border-[color:var(--app-line)] bg-[color:var(--app-sunk)] px-4 py-3">Next step</th>
                    <th scope="col" className="w-[16%] border-b border-[color:var(--app-line)] bg-[color:var(--app-sunk)] px-4 py-3">Due</th>
                  </tr>
                </thead>
                <tbody>
                  {appRows.map((a, i) => {
                    const last = i === appRows.length - 1 ? "" : "border-b border-[color:var(--app-line)]";
                    const urgent = a.days_left != null && a.days_left >= 0 && a.days_left <= 14 && !["Submitted", "Under Review", "Interview", "Accepted", "Rejected"].includes(a.status);
                    return (
                      <tr key={a.id}>
                        <th scope="row" className={`px-4 py-3.5 text-left align-middle font-bold text-[color:var(--app-text)] ${last}`}>
                          <Link to="/tracker" className="hover:underline">{a.university_name}</Link>
                          <span className="block text-xs font-medium text-[color:var(--app-muted)]">{a.program_name}</span>
                        </th>
                        <td className={`px-4 py-3.5 align-middle ${last}`}>
                          <StatusChip status={a.status} />
                        </td>
                        <td className={`px-4 py-3.5 align-middle text-[color:var(--app-text-3)] ${last}`}>{nextStep(a)}</td>
                        <td className={`whitespace-nowrap px-4 py-3.5 align-middle font-bold ${urgent ? "text-[color:var(--app-bad)]" : "text-[color:var(--app-text)]"} ${last}`}>
                          {a.application_deadline ? fmtDate(a.application_deadline) : "Not set"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Assistant */}
        <section className="flex min-w-0 flex-[1_1_320px] flex-col gap-3.5 rounded-[18px] border border-[color:var(--app-ask-line)] bg-[image:var(--app-ask-grad)] p-5 md:p-6" aria-labelledby="h-ask">
          <h2 id="h-ask" className="flex items-center gap-2.5 text-[17px] font-extrabold text-[color:var(--app-text)]">
            <span className="bb-d-dot bg-[#5AB0FF]" aria-hidden="true" /> Assistant
          </h2>
          <p className="max-w-[92%] self-start rounded-[14px] rounded-bl-[4px] border border-[color:var(--app-line)] bg-[color:var(--app-bubble)] px-3.5 py-3 text-sm leading-relaxed text-[color:var(--app-text-2)]">
            Ask about scholarships, visas or universities{country ? ` in ${country.name}` : ""}. I answer from Beyond Borders' records and link the official page.
          </p>
          <div className="flex flex-wrap gap-2">
            {askIdeas.map((q) => (
              <Link key={q} to={`/assistant?q=${encodeURIComponent(q)}`} className="flex min-h-[36px] items-center rounded-full border border-[color:var(--app-line-strong)] px-3 text-xs font-bold text-[color:var(--app-text-2)] hover:bg-[color:var(--app-row-hover)]">
                {q}
              </Link>
            ))}
          </div>
          <form onSubmit={onAsk} className="mt-auto flex items-center gap-2 rounded-xl border border-[color:var(--app-line)] bg-[color:var(--app-bubble)] py-1.5 pl-3.5 pr-1.5">
            <label htmlFor="dash-ask" className="sr-only">Ask a question</label>
            <input id="dash-ask" value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="Ask about your plan" className="bb-bare min-w-0 flex-1 border-0 bg-transparent p-0 text-sm text-[color:var(--app-text)] placeholder:text-[color:var(--app-faint)] focus:outline-none focus:ring-0" />
            <button type="submit" aria-label="Send" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[9px] bg-[color:var(--app-btn)] text-[color:var(--app-btn-text)] hover:bg-[color:var(--app-btn-hover)]">
              <Icon name="arrow" className="h-4 w-4" strokeWidth={2.6} />
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- the year ahead */

function YearAhead({ country, visa, deadlines, docsLeft, destination }: { country: Country | null; visa: VisaSummary | null; deadlines: Deadline[]; docsLeft: number; destination: string | null }) {
  const now = new Date();
  const start = now.getMonth();
  const col = (month: number) => (month - start + 12) % 12; // 0 = this month
  const months = Array.from({ length: COLS }, (_, i) => MONTHS[(start + i) % 12]);

  // Deadlines in the window, one marker per month.
  const marks = new Map<number, Deadline[]>();
  for (const d of deadlines) {
    const dt = dayOf(d.date);
    const c = (dt.getFullYear() - now.getFullYear()) * 12 + dt.getMonth() - start;
    if (c < 0 || c >= COLS) continue;
    marks.set(c, [...(marks.get(c) ?? []), d]);
  }
  const firstDeadline = Math.min(...[...marks.keys(), COLS]);

  // The destination's main intake: when to apply, the visa, and when classes start.
  const intake = country?.intakes?.[0] ?? null;
  const win = monthsIn(intake?.application_window);
  const startMonth = monthsIn(intake?.study_start)[0];
  const classesAt = startMonth != null ? col(startMonth) : null;
  let applyFrom = win.length ? col(win[0]) : null;
  let applyTo = win.length > 1 ? col(win[1]) : applyFrom;
  if (applyFrom != null && applyTo != null && applyTo < applyFrom) applyTo = applyFrom;
  if (classesAt != null && applyFrom != null && applyFrom > classesAt) applyFrom = applyTo = null; // window already passed this year
  const visaFrom = classesAt != null ? Math.max((applyTo ?? 0) + 1, classesAt - 3) : null;
  const visaTo = classesAt != null ? classesAt - 1 : null;
  const visaText = visa?.processing_time ? `Visa takes ${visa.processing_time.split(/[(.;]/)[0].trim().replace(/^about /i, "about ")}` : "Student visa";

  const docsTo = Math.max(2, Math.min(3, firstDeadline === COLS ? 2 : firstDeadline));
  const today = (now.getDate() - 1) / new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

  const bar = "truncate rounded-lg px-2.5 py-[7px] text-[13px] font-bold";

  return (
    <section className="bb-d-panel flex flex-col gap-4 p-5 md:p-6" aria-labelledby="h-year">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="h-year" className="text-[19px] font-extrabold text-[color:var(--app-text)]">The year ahead</h2>
        <span className="text-sm text-[color:var(--app-muted)]">
          {country && intake ? `${country.name}, ${intake.name.toLowerCase()} starting ${intake.study_start ?? ""}`.trim() : destination ? destination : (
            <Link to="/profile" className="font-semibold text-[color:var(--app-accent)] hover:underline">Choose a destination in your profile to see intakes and visa timing</Link>
          )}
        </span>
      </div>
      <div className="overflow-x-auto">
        <div className="relative z-0 grid min-w-[860px] grid-cols-11 gap-y-2.5" role="list" aria-label="Plan by month">
          {months.map((m, i) => (
            <span key={m + i} className={`text-xs font-bold ${i === 0 ? "text-[color:var(--app-text)]" : "text-[color:var(--app-muted)]"}`} style={{ gridRow: 1, gridColumn: i + 1 }}>
              {m}
            </span>
          ))}
          {docsLeft > 0 && (
            <div role="listitem" className={`${bar} bg-[#FFC24D] text-[#0B1630]`} style={{ gridRow: 2, gridColumn: `1 / ${docsTo + 1}` }}>
              {docsLeft} {docsLeft === 1 ? "document" : "documents"} left
            </div>
          )}
          {[...marks.entries()].map(([c, list]) => (
            <Link
              key={c}
              to={list[0].to}
              role="listitem"
              title={list.map((d) => `${fmtDate(d.date)}: ${d.title}`).join("\n")}
              className={`${bar} mr-2 bg-[#FF7A66] text-[#0B1630] hover:bg-[#FF9C8C]`}
              style={{ gridRow: 3, gridColumn: c + 1 }}
            >
              {list.length === 1 ? `${dayOf(list[0].date).getDate()} ${MONTHS[dayOf(list[0].date).getMonth()]}` : `${list.length} due`}
            </Link>
          ))}
          {applyFrom != null && applyTo != null && (
            <div role="listitem" className={`${bar} bg-[#5AB0FF] text-[#0B1630]`} style={{ gridRow: 4, gridColumn: `${applyFrom + 1} / ${applyTo + 2}` }}>
              Apply to universities
            </div>
          )}
          {visaFrom != null && visaTo != null && visaTo >= visaFrom && visaTo < COLS && (
            <div role="listitem" className={`${bar} border-[1.5px] border-[color:var(--app-visa-line)] py-1.5 text-[color:var(--app-text)]`} style={{ gridRow: 5, gridColumn: `${visaFrom + 1} / ${visaTo + 2}` }}>
              {visaText}
            </div>
          )}
          {classesAt != null && classesAt < COLS && (
            <div role="listitem" className={`${bar} bg-[#45D49E] text-[#0B1630]`} style={{ gridRow: 6, gridColumn: classesAt + 1 }}>
              Classes
            </div>
          )}
          <div aria-hidden="true" className="absolute bottom-0 top-[22px] -z-10 w-[2px] bg-[color:var(--app-today)]" style={{ left: `${(today / COLS) * 100}%` }} />
        </div>
      </div>
      {marks.size === 0 && !country && <p className="text-sm text-[color:var(--app-muted)]">Save scholarships or add applications to see their deadlines here.</p>}
    </section>
  );
}

/* ---------------------------------------------------------------- small parts */

function PanelHead({ id, dot, title, link }: { id: string; dot: string; title: string; link: { to: string; label: string } }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 id={id} className="flex items-center gap-2.5 text-[17px] font-extrabold text-[color:var(--app-text)]">
        <span className="bb-d-dot" style={{ backgroundColor: dot }} aria-hidden="true" /> {title}
      </h2>
      <Link to={link.to} className="text-[13px] font-bold text-[color:var(--app-accent)] hover:underline">{link.label}</Link>
    </div>
  );
}

function Ring({ done, total }: { done: number; total: number }) {
  const c = 2 * Math.PI * 34;
  const part = total ? (done / total) * c : 0;
  return (
    <svg width="84" height="84" viewBox="0 0 84 84" role="img" aria-label={`${done} of ${total} documents ready`} className="shrink-0">
      <circle cx="42" cy="42" r="34" fill="none" style={{ stroke: "var(--app-line)" }} strokeWidth="10" />
      <circle cx="42" cy="42" r="34" fill="none" stroke="#FFC24D" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${part} ${c - part}`} transform="rotate(-90 42 42)" />
      <text x="42" y="47" textAnchor="middle" fontSize="17" fontWeight="800" style={{ fill: "var(--app-text)" }} fontFamily="Manrope Variable, Manrope, sans-serif">
        {done}/{total}
      </text>
    </svg>
  );
}

const STATUS_COLOURS: Record<string, string> = {
  Planning: "bg-[rgba(157,176,209,0.16)] text-[color:var(--app-text-3)]",
  "Documents Pending": "bg-[rgba(255,194,77,0.16)] text-[color:var(--app-warn)]",
  "Ready to Apply": "bg-[rgba(69,212,158,0.16)] text-[color:var(--app-good)]",
  Submitted: "bg-[rgba(90,176,255,0.16)] text-[color:var(--app-info)]",
  "Under Review": "bg-[rgba(90,176,255,0.16)] text-[color:var(--app-info)]",
  Interview: "bg-[rgba(90,176,255,0.22)] text-[color:var(--app-info)]",
  Accepted: "bg-[rgba(69,212,158,0.24)] text-[color:var(--app-good)]",
  Rejected: "bg-[rgba(255,122,102,0.16)] text-[color:var(--app-bad)]",
};

function StatusChip({ status }: { status: string }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-extrabold ${STATUS_COLOURS[status] ?? STATUS_COLOURS.Planning}`}>{status}</span>;
}

function nextStep(a: Application): string {
  if (["Submitted", "Under Review"].includes(a.status)) return "Wait for the decision";
  if (a.status === "Interview") return "Prepare for the interview";
  if (a.status === "Accepted") return "Start your visa application";
  if (["Rejected", "Withdrawn"].includes(a.status)) return "Nothing to do";
  const todo = a.checklist.find((c) => !c.done);
  return todo ? `Finish: ${todo.name}` : "Submit the application";
}

function Loading({ rows }: { rows: number }) {
  return (
    <div className="flex flex-col gap-2.5" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-14 animate-pulse rounded-xl bg-[color:var(--app-row)]" />
      ))}
    </div>
  );
}

function Empty({ icon, text, to, cta }: { icon: IconName; text: string; to: string; cta: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[color:var(--app-line-strong)] p-5 text-center">
      <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[color:var(--app-active)] text-[color:var(--app-accent)]">
        <Icon name={icon} />
      </span>
      <p className="max-w-xs text-sm text-[color:var(--app-text-3)]">{text}</p>
      <Link to={to} className="text-sm font-bold text-[color:var(--app-accent)] hover:underline">{cta}</Link>
    </div>
  );
}
