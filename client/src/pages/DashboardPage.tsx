import { motion } from "framer-motion";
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
        list.push({ key: `a${a.id}`, title: a.university_name, sub: `${a.program_name} · application`, days: daysUntil(a.application_deadline), to: "/tracker", kind: "application" });
      }
    }
    for (const s of saved ?? []) {
      if (s.timeline_status === "Open" && s.days_until_close != null) {
        list.push({ key: `s${s.id}`, title: s.name, sub: `${s.country} · scholarship`, days: s.days_until_close, to: `/scholarships/${s.id}`, kind: "scholarship" });
      }
    }
    return list.filter((d) => d.days >= 0).sort((a, b) => a.days - b.days).slice(0, 5);
  }, [apps, saved]);

  const topMatches = useMemo(
    () => (matches ?? []).filter((m) => m.timeline_status !== "Closed").sort((a, b) => b.match.score - a.match.score).slice(0, 3),
    [matches]
  );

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
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 p-6 text-white shadow-2xl shadow-indigo-500/25 md:p-8">
          <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-2xl" aria-hidden="true" />
          <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-cyan-300/20 blur-3xl" aria-hidden="true" />
          <svg className="bb-float pointer-events-none absolute right-6 top-6 hidden h-28 w-28 text-white/15 md:block" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9Z" />
          </svg>
          <p className="relative text-sm font-bold uppercase tracking-[0.2em] text-white/80">Student Dashboard</p>
          <div className="relative mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
            {stats.map((s) => (
              <Link key={s.label} to={s.to} className="group rounded-2xl bg-white/12 p-4 ring-1 ring-white/20 backdrop-blur transition hover:bg-white/20" style={{ backgroundColor: "rgba(255,255,255,0.12)" }}>
                <Icon name={s.icon} className="h-5 w-5 text-white/80" />
                <p className="mt-2 text-3xl font-extrabold tracking-tight">
                  <CountUp to={s.value} />
                </p>
                <p className="text-xs font-medium text-white/80">{s.label}</p>
              </Link>
            ))}
          </div>
        </section>
      </StaggerItem>

      {/* Profile completion: hidden once complete (feedback spec). */}
      {completionPercent < 100 && (
        <StaggerItem>
          <section className="bb-card flex flex-col gap-5 p-6 sm:flex-row sm:items-center md:p-7">
            <ProgressRing value={completionPercent} size={92} stroke={9} sublabel="done" />
            <div className="flex-1">
              <h2 className="text-lg font-bold text-slate-900">Finish your profile</h2>
              <p className="mt-1 text-sm text-slate-600">Complete all 10 academic and preference fields to unlock accurate scholarship matches and smarter suggestions.</p>
            </div>
            <Link to="/profile" className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:brightness-110">
              Complete profile <Icon name="arrow" className="h-4 w-4" />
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
              <Link to="/tracker" className="text-sm font-semibold text-indigo-700 hover:underline">Tracker →</Link>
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
                {deadlines.map((d, i) => (
                  <motion.li key={d.key} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + i * 0.07 }} className="relative">
                    <span className={`absolute -left-[33px] top-1.5 h-4 w-4 rounded-full border-4 border-white shadow ${d.days <= 7 ? "bg-red-500" : d.days <= 30 ? "bg-amber-500" : "bg-emerald-500"}`} aria-hidden="true" />
                    <Link to={d.to} className="flex items-center justify-between gap-3 rounded-xl p-2 transition hover:bg-slate-50">
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-slate-900">{d.title}</span>
                        <span className="block truncate text-xs text-slate-500">{d.sub}</span>
                      </span>
                      <DaysLeft days={d.days} />
                    </Link>
                  </motion.li>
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
                <Icon name="sparkle" className="h-5 w-5 text-fuchsia-500" /> Your best matches
              </h2>
              <Link to="/scholarships?view=matches" className="text-sm font-semibold text-indigo-700 hover:underline">All →</Link>
            </div>
            {matches === null ? (
              <div className="mt-4 space-y-3">
                <CardSkeleton lines={1} />
              </div>
            ) : topMatches.length === 0 ? (
              <EmptyHint icon="sparkle" text="Complete your profile to see scholarships that fit you." to="/profile" cta="Complete profile" />
            ) : (
              <ul className="mt-4 space-y-3">
                {topMatches.map((m) => (
                  <li key={m.id}>
                    <Link to={`/scholarships/${m.id}`} className="bb-lift flex items-center gap-4 rounded-2xl border border-slate-100 p-3">
                      <ProgressRing value={m.match.score} size={56} stroke={6} />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-slate-900">{m.name}</span>
                        <span className="block truncate text-xs text-slate-500">{m.country} · {m.match.label}</span>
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
            { to: "/explore", icon: "compass" as IconName, title: "Explore", text: "Countries on a world map", tone: "from-indigo-500 to-blue-500" },
            { to: "/guides", icon: "book" as IconName, title: "Application guide", text: "Step by step", tone: "from-violet-500 to-fuchsia-500" },
            { to: "/compare", icon: "scale" as IconName, title: "Compare", text: "Costs side by side", tone: "from-emerald-500 to-teal-500" },
            { to: "/visa", icon: "plane" as IconName, title: "Visa", text: "Checklists", tone: "from-amber-500 to-orange-500" },
          ].map((q) => (
            <Link key={q.to} to={q.to} className="bb-card bb-lift group p-4">
              <span className={`flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br ${q.tone} text-white shadow-lg transition group-hover:scale-110`}>
                <Icon name={q.icon} />
              </span>
              <p className="mt-3 font-bold text-slate-900">{q.title}</p>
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
    <div className="mt-4 flex flex-col items-center rounded-2xl border border-dashed border-slate-300 p-6 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
        <Icon name={icon} />
      </span>
      <p className="mt-3 max-w-xs text-sm text-slate-600">{text}</p>
      <Link to={to} className="mt-3 text-sm font-semibold text-indigo-700 hover:underline">{cta} →</Link>
    </div>
  );
}
