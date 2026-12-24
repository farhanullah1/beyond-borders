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
        <section className="overflow-hidden rounded-xl bg-ink-900 text-white dark:bg-[#0d1f36]">
          <div className="flex items-end justify-between gap-4 px-6 pt-6 md:px-8 md:pt-7">
            <h1 className="text-[1.75rem] font-bold leading-none md:text-[2rem]">Student dashboard</h1>
            <Link to="/explore" className="hidden text-sm font-medium text-white/70 hover:text-white sm:inline">Explore destinations</Link>
          </div>
          <dl className="mt-6 grid grid-cols-2 border-t border-white/10 md:grid-cols-4">
            {stats.map((s, i) => (
              <Link
                key={s.label}
                to={s.to}
                className={`group px-6 py-5 transition-colors hover:bg-white/5 md:px-8 ${i % 2 ? "border-l border-white/10" : ""} ${i > 1 ? "border-t border-white/10 md:border-t-0" : ""} ${i === 2 ? "md:border-l" : ""}`}
              >
                <dt className="flex items-center gap-2 text-sm text-white/65">
                  <Icon name={s.icon} className="h-4 w-4" /> {s.label}
                </dt>
                <dd className="font-display mt-1 text-[2.25rem] font-bold leading-none tabular-nums">
                  <CountUp to={s.value} />
                </dd>
              </Link>
            ))}
          </dl>
        </section>
      </StaggerItem>

      {/* Profile completion: hidden once complete (feedback spec). */}
      {completionPercent < 100 && (
        <StaggerItem>
          <section className="bb-card flex flex-col gap-5 p-6 sm:flex-row sm:items-center md:p-7">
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
