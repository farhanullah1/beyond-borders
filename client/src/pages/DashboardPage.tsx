import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, type Application, type Scholarship, type ScholarshipMatch, type TrackerMetrics, type User } from "../api/client";
import { Icon, type IconName } from "../components/ui/Icon";
import { CardSkeleton, CountUp, DaysLeft, ProgressRing, Stagger, StaggerItem } from "../components/ui/Motion";

interface DashboardPageProps {
  user: User;
  completionPercent: number;
}

interface Deadline {
  key: string;
  title: string;
  sub: string;
  days: number;
  to: string;
  kind: "application" | "scholarship";
}

const daysUntil = (iso: string) => Math.ceil((new Date(`${iso.slice(0, 10)}T23:59:59`).getTime() - Date.now()) / 86_400_000);

export function DashboardPage({ completionPercent }: DashboardPageProps) {
  const [saved, setSaved] = useState<Scholarship[] | null>(null);
  const [apps, setApps] = useState<{ metrics: TrackerMetrics; data: Application[] } | null>(null);
  const [matches, setMatches] = useState<Array<Scholarship & { match: ScholarshipMatch }> | null>(null);

  useEffect(() => {
    api.getSavedScholarships().then((r) => setSaved(r.data)).catch(() => setSaved([]));
    api.getTracker().then((r) => setApps({ metrics: r.metrics, data: r.data })).catch(() => setApps({ metrics: { total: 0, in_progress: 0, submitted: 0, accepted: 0, urgent_deadlines: 0, missed_deadlines: 0 }, data: [] }));
    api.getScholarshipMatches().then((r) => setMatches(r.data)).catch(() => setMatches([]));
  }, []);

  const deadlines = useMemo<Deadline[]>(() => {
    const list: Deadline[] = [];
    for (const a of apps?.data ?? []) {
      if (a.application_deadline && !["Submitted", "Accepted", "Rejected", "Withdrawn"].includes(a.status)) {
        list.push({ key: `a${a.id}`, title: a.university_name, sub: `Application: ${a.program_name}`, days: daysUntil(a.application_deadline), to: "/tracker", kind: "application" });
      }
    }
    for (const s of saved ?? []) {
      if (s.timeline_status === "Open" && s.days_until_close != null) {
        list.push({ key: `s${s.id}`, title: s.name, sub: `Scholarship in ${s.country}`, days: s.days_until_close, to: `/scholarships/${s.id}`, kind: "scholarship" });
      }
    }
    return list.filter((d) => d.days >= 0).sort((a, b) => a.days - b.days).slice(0, 5);
  }, [apps, saved]);

  const topMatches = useMemo(
    () => (matches ?? []).filter((m) => m.timeline_status !== "Closed").sort((a, b) => b.match.score - a.match.score).slice(0, 3),
    [matches]
  );

  // Where the student is on the way abroad: profile, shortlist, apply, visa, fly.
  const stage = completionPercent < 100 ? 0 : !apps || apps.metrics.total === 0 ? 1 : apps.metrics.accepted > 0 ? 3 : 2;
  const stampDate = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

  const stats: { label: string; value: number; icon: IconName; to: string }[] = [
    { label: "Applications", value: apps?.metrics.total ?? 0, icon: "list", to: "/tracker" },
    { label: "Submitted", value: apps?.metrics.submitted ?? 0, icon: "check", to: "/tracker" },
    { label: "Saved funding", value: saved?.length ?? 0, icon: "wallet", to: "/scholarships" },
    { label: "Due in 14 days", value: deadlines.filter((d) => d.days <= 14).length, icon: "clock", to: "/tracker" },
  ];

  return (
    <Stagger className="space-y-6">
      {/* Hero: only the dashboard label, no greeting or email (feedback spec). */}
      <StaggerItem>
        <section className="overflow-hidden rounded-2xl border border-slate-200 shadow-[0_18px_40px_-28px_rgba(15,39,66,0.6)]">
          <div className="flex items-center justify-between gap-4 bg-ink-900 px-5 py-3.5 text-white dark:bg-[#0d1f36] md:px-7">
            <div className="flex items-center gap-3">
              <Emblem />
              <div>
                <p className="text-[11px] text-white/55">Beyond Borders</p>
                <h1 className="text-xl font-bold leading-tight md:text-2xl">Student dashboard</h1>
              </div>
            </div>
            <Link to="/explore" className="hidden items-center gap-1.5 rounded-full border border-white/20 px-3 py-1.5 text-sm text-white/85 hover:bg-white/10 sm:inline-flex">
              <Icon name="compass" className="h-4 w-4" /> Explore destinations
            </Link>
          </div>
          <div className="bb-visa-page px-4 pb-6 pt-7 md:px-8">
            <div className="grid grid-cols-2 place-items-center gap-x-4 gap-y-7 sm:grid-cols-4">
              {stats.map((s, i) => (
                <Link
                  key={s.label}
                  to={s.to}
                  className={`bb-ink ${STAMP_STYLE[i].shape} ${STAMP_STYLE[i].color}`}
                  style={{ transform: `rotate(${STAMP_STYLE[i].rotate}deg)` }}
                >
                  <span className="text-[11px] font-semibold leading-tight">{s.label}</span>
                  <span className="font-display text-[2.1rem] font-extrabold leading-none tabular-nums">
                    <CountUp to={s.value} />
                  </span>
                  <span className="text-[10px] font-medium opacity-80">{stampDate}</span>
                </Link>
              ))}
            </div>
            <JourneyRoute stage={stage} />
          </div>
        </section>
      </StaggerItem>

      {/* Profile completion: hidden once complete (feedback spec). */}
      {completionPercent < 100 && (
        <StaggerItem>
          <section className="flex flex-col gap-5 rounded-xl border border-avion-200 bg-[linear-gradient(100deg,#ffffff_0%,#eef4ff_100%)] p-6 dark:bg-[linear-gradient(100deg,#102238_0%,#13304f_100%)] sm:flex-row sm:items-center md:p-7">
            <ProgressRing value={completionPercent} size={92} stroke={9} sublabel="done" />
            <div className="flex-1">
              <h2 className="text-lg font-bold text-slate-900">Finish your profile</h2>
              <p className="mt-1 text-sm text-slate-600">Fill in the 10 academic and preference fields so scholarship matches can check your grades, subject and English score.</p>
            </div>
            <Link to="/profile" className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700">
              Complete profile
            </Link>
          </section>
        </StaggerItem>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Upcoming deadlines */}
        <StaggerItem className="lg:col-span-3">
          <section className="bb-card h-full p-6">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                <Icon name="clock" className="h-5 w-5 text-indigo-600" /> Upcoming deadlines
              </h2>
              <Link to="/tracker" className="text-sm font-semibold text-indigo-700 hover:underline">Open tracker</Link>
            </div>
            {apps === null || saved === null ? (
              <div className="mt-4 space-y-3">
                <CardSkeleton lines={1} />
                <CardSkeleton lines={1} />
              </div>
            ) : deadlines.length === 0 ? (
              <EmptyHint icon="clock" text="No deadlines yet. Add an application in the Tracker or save a scholarship, and countdowns will appear here." to="/tracker" cta="Open Tracker" />
            ) : (
              <ol className="relative mt-5 space-y-4 border-l-2 border-dashed border-slate-200 pl-6">
                {deadlines.map((d) => (
                  <li key={d.key} className="relative">
                    <span className={`absolute -left-[33px] top-1.5 h-4 w-4 rounded-full border-4 border-white shadow ${d.days <= 7 ? "bg-red-500" : d.days <= 30 ? "bg-amber-500" : "bg-emerald-500"}`} aria-hidden="true" />
                    <Link to={d.to} className="flex items-center justify-between gap-3 rounded-xl p-2 transition hover:bg-slate-50">
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-slate-900">{d.title}</span>
                        <span className="block truncate text-xs text-slate-500">{d.sub}</span>
                      </span>
                      <DaysLeft days={d.days} />
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </StaggerItem>

        {/* Best matches */}
        <StaggerItem className="lg:col-span-2">
          <section className="bb-card h-full p-6">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                <Icon name="wallet" className="h-5 w-5 text-gold-600" /> Scholarships that fit you
              </h2>
              <Link to="/scholarships?view=matches" className="text-sm font-semibold text-indigo-700 hover:underline">See all</Link>
            </div>
            {matches === null ? (
              <div className="mt-4 space-y-3">
                <CardSkeleton lines={1} />
              </div>
            ) : topMatches.length === 0 ? (
              <EmptyHint icon="wallet" text="Complete your profile to see scholarships that fit you." to="/profile" cta="Complete profile" />
            ) : (
              <ul className="mt-4 space-y-3">
                {topMatches.map((m) => (
                  <li key={m.id}>
                    <Link to={`/scholarships/${m.id}`} className="flex items-center gap-4 rounded-lg border border-slate-200 p-3 transition-colors hover:border-avion-300">
                      <ProgressRing value={m.match.score} size={56} stroke={6} />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-slate-900">{m.name}</span>
                        <span className="block truncate text-xs text-slate-500">{m.country}, {m.match.label.toLowerCase()}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </StaggerItem>
      </div>

      {/* Quick actions */}
      <StaggerItem>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            { to: "/explore", icon: "compass" as IconName, title: "Explore", text: "17 destinations on a map", tone: "bg-indigo-50 text-indigo-700" },
            { to: "/guides", icon: "book" as IconName, title: "Application guide", text: "Step by step", tone: "bg-sky-50 text-sky-800" },
            { to: "/compare", icon: "scale" as IconName, title: "Compare", text: "Costs side by side", tone: "bg-emerald-50 text-emerald-800" },
            { to: "/visa", icon: "plane" as IconName, title: "Visa", text: "Checklists and money", tone: "bg-red-50 text-red-700" },
          ].map((q) => (
            <Link key={q.to} to={q.to} className="bb-card bb-lift group p-4">
              <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${q.tone}`}>
                <Icon name={q.icon} />
              </span>
              <p className="mt-3 font-semibold text-slate-900">{q.title}</p>
              <p className="text-xs text-slate-500">{q.text}</p>
            </Link>
          ))}
        </div>
      </StaggerItem>
    </Stagger>
  );
}

function EmptyHint({ icon, text, to, cta }: { icon: IconName; text: string; to: string; cta: string }) {
  return (
    <div className="mt-4 flex flex-col items-center rounded-xl border border-dashed border-slate-300 p-6 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
        <Icon name={icon} />
      </span>
      <p className="mt-3 max-w-xs text-sm text-slate-600">{text}</p>
      <Link to={to} className="mt-3 text-sm font-semibold text-indigo-700 hover:underline">{cta}</Link>
    </div>
  );
}

// Each number is an ink stamp: its own colour, shape and tilt, like entries in a passport.
const STAMP_STYLE = [
  { color: "text-avion-700", shape: "h-[104px] w-[132px] rounded-lg px-2", rotate: -6 },
  { color: "text-emerald-700", shape: "h-[118px] w-[118px] rounded-full", rotate: 7 },
  { color: "text-gold-700", shape: "h-[100px] w-[140px] rounded-[50%] px-3", rotate: -3 },
  { color: "text-red-600", shape: "h-[104px] w-[128px] rounded-md px-2", rotate: 5 },
];

/** The passport crest: a globe in gold line on navy. */
function Emblem() {
  return (
    <svg viewBox="0 0 48 48" className="h-11 w-11 shrink-0" aria-hidden="true">
      <circle cx="24" cy="24" r="22" fill="none" stroke="#E9A23B" strokeWidth="1.5" />
      <circle cx="24" cy="24" r="14" fill="none" stroke="#E9A23B" strokeWidth="1.6" />
      <path d="M10 24h28M24 10c4.5 4 6.5 8.7 6.5 14s-2 10-6.5 14c-4.5-4-6.5-8.7-6.5-14s2-10 6.5-14Z" fill="none" stroke="#E9A23B" strokeWidth="1.6" />
      <path d="M12.5 17h23M12.5 31h23" fill="none" stroke="#E9A23B" strokeWidth="1" opacity="0.7" />
    </svg>
  );
}

const STOPS = ["Profile", "Shortlist", "Apply", "Visa", "Fly"];

/** A flight route with five stops and a plane at the student's current stage. */
function JourneyRoute({ stage }: { stage: number }) {
  return (
    <div className="mt-8" aria-label={`Your route: now at ${STOPS[stage]}`}>
      <p className="mb-3 text-center text-sm font-semibold text-slate-700">Your route abroad</p>
      <ol className="relative mx-auto flex max-w-2xl items-start justify-between">
        <span className="absolute left-[10%] right-[10%] top-[13px] border-t-2 border-dashed border-avion-300" aria-hidden="true" />
        <span
          className="absolute left-[10%] top-[12px] h-[3px] rounded bg-avion-600 transition-all duration-700"
          style={{ width: `${(stage / (STOPS.length - 1)) * 80}%` }}
          aria-hidden="true"
        />
        {STOPS.map((label, i) => (
          <li key={label} className="relative z-10 flex w-1/5 flex-col items-center gap-1.5">
            {i === stage ? (
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gold-500 text-ink-900 ring-4 ring-gold-200">
                <Icon name="plane" className="h-4 w-4" />
              </span>
            ) : (
              <span className={`flex h-7 w-7 items-center justify-center rounded-full border-2 ${i < stage ? "border-avion-600 bg-avion-600 text-white" : "border-slate-300 bg-white text-slate-400"}`}>
                {i < stage ? <Icon name="check" className="h-3.5 w-3.5" strokeWidth={3} /> : <span className="text-[11px] font-semibold">{i + 1}</span>}
              </span>
            )}
            <span className={`text-xs ${i === stage ? "font-semibold text-slate-900" : "text-slate-500"}`}>{label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
