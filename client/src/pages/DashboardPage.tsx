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

  // Where the student is on the way abroad: profile, shortlist, apply, visa, depart.
  const stage = completionPercent < 100 ? 0 : !apps || apps.metrics.total === 0 ? 1 : apps.metrics.accepted > 0 ? 3 : 2;

  const stats: { label: string; value: number; icon: IconName; to: string }[] = [
    { label: "Applications", value: apps?.metrics.total ?? 0, icon: "list", to: "/tracker" },
    { label: "Submitted", value: apps?.metrics.submitted ?? 0, icon: "check", to: "/tracker" },
    { label: "Saved scholarships", value: saved?.length ?? 0, icon: "wallet", to: "/scholarships" },
    { label: "Due in 14 days", value: deadlines.filter((d) => d.days <= 14).length, icon: "clock", to: "/tracker" },
  ];

  return (
    <Stagger className="space-y-6">
      {/* Hero: only the dashboard label, no greeting or email (feedback spec). */}
      <StaggerItem>
        <section className="flex flex-wrap items-end justify-between gap-4 pt-2">
          <div>
            <h1 className="text-[2.4rem] font-semibold leading-[1.05] text-slate-900 md:text-[3rem]">Student dashboard</h1>
            <p className="mt-2 text-[16px] text-slate-600">Your plan, your deadlines and the scholarships that fit you.</p>
          </div>
          <Link to="/explore" className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:border-avion-400">
            <Icon name="compass" className="h-4 w-4 text-avion-600" /> Explore destinations
          </Link>
        </section>
      </StaggerItem>

      <StaggerItem>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 md:p-7" aria-labelledby="h-plan">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="h-plan" className="text-xl font-semibold text-slate-900">Your plan</h2>
            <p className="text-sm text-slate-500">Step {stage + 1} of {STEPS.length}: {STEPS[stage].label}</p>
          </div>
          <PlanSteps stage={stage} />
          <div className="mt-6 grid grid-cols-2 gap-3 border-t border-slate-100 pt-5 md:grid-cols-4">
            {stats.map((s, i) => (
              <Link key={s.label} to={s.to} className="group rounded-xl p-3 transition-colors hover:bg-slate-50">
                <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${STAT_TONES[i]}`}>
                  <Icon name={s.icon} className="h-[18px] w-[18px]" />
                </span>
                <span className="mt-3 block font-display text-[2.2rem] font-semibold leading-none tabular-nums text-slate-900">
                  <CountUp to={s.value} />
                </span>
                <span className="mt-1 block text-sm text-slate-600">{s.label}</span>
              </Link>
            ))}
          </div>
        </section>
      </StaggerItem>

      {/* Profile completion: hidden once complete (feedback spec). */}
      {completionPercent < 100 && (
        <StaggerItem>
          <section className="flex flex-col gap-5 rounded-2xl border border-avion-200 bg-avion-50/60 p-6 sm:flex-row sm:items-center md:p-7">
            <ProgressRing value={completionPercent} size={92} stroke={9} sublabel="done" />
            <div className="flex-1">
              <h2 className="text-xl font-semibold text-slate-900">Finish your profile</h2>
              <p className="mt-1 text-sm text-slate-600">Fill in the 10 academic and preference fields so scholarship matches can check your grades, subject and English score.</p>
            </div>
            <Link to="/profile" className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-indigo-600 px-6 text-sm font-semibold text-white transition-colors hover:bg-indigo-700">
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
              <h2 className="text-xl font-semibold text-slate-900">Upcoming deadlines</h2>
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
              <ol className="relative mt-5 space-y-4 border-l-2 border-slate-100 pl-6">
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
              <h2 className="text-xl font-semibold text-slate-900">Scholarships that fit you</h2>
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
            { to: "/explore", icon: "compass" as IconName, title: "Explore", text: "17 destinations to compare", tone: "bg-indigo-50 text-indigo-700" },
            { to: "/guides", icon: "book" as IconName, title: "Application guide", text: "Step by step", tone: "bg-sky-50 text-sky-800" },
            { to: "/compare", icon: "scale" as IconName, title: "Compare", text: "Costs side by side", tone: "bg-emerald-50 text-emerald-800" },
            { to: "/visa", icon: "shield" as IconName, title: "Visa", text: "Checklists and money", tone: "bg-red-50 text-red-700" },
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

const STAT_TONES = ["bg-avion-50 text-avion-700", "bg-pine-50 text-pine-700", "bg-gold-50 text-gold-700", "bg-coral-50 text-coral-700"];

const STEPS = [
  { label: "Profile", text: "Your grades and plans" },
  { label: "Shortlist", text: "Countries and scholarships" },
  { label: "Apply", text: "Track every application" },
  { label: "Visa", text: "Documents and money" },
  { label: "Depart", text: "Ready to start" },
];

/** Five steps from profile to departure, with the student's current step marked. */
function PlanSteps({ stage }: { stage: number }) {
  return (
    <ol className="mt-5 grid grid-cols-5 gap-1.5" aria-label={`Your plan: now at ${STEPS[stage].label}`}>
      {STEPS.map((step, i) => (
        <li key={step.label} aria-current={i === stage ? "step" : undefined}>
          <span
            className={`block h-1.5 rounded-full ${i < stage ? "bg-avion-600" : i === stage ? "bg-gold-400" : "bg-slate-200"}`}
            aria-hidden="true"
          />
          <span className="mt-2.5 flex items-center gap-1.5">
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                i < stage ? "bg-avion-600 text-white" : i === stage ? "bg-gold-400 text-ink-900" : "bg-slate-100 text-slate-500"
              }`}
            >
              {i < stage ? <Icon name="check" className="h-3 w-3" strokeWidth={3} /> : i + 1}
            </span>
            <span className={`hidden truncate text-sm sm:inline ${i === stage ? "font-semibold text-slate-900" : "text-slate-600"}`}>{step.label}</span>
          </span>
          <span className="mt-0.5 hidden text-xs text-slate-500 md:block">{step.text}</span>
        </li>
      ))}
    </ol>
  );
}
