import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, type AdminOverview, type User } from "../../api/client";
import { ACTION_LABELS, AdminShell, ErrorBox, canSee, timeAgo } from "./AdminShell";

export function AdminOverviewPage({ user }: { user: User }) {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.adminOverview().then(setData).catch((e: Error) => setError(e.message));
  }, []);

  const isAdmin = canSee(user.role, "admin");
  const needsReview = data ? Object.entries(data.content).filter(([, c]) => c.needs_review > 0) : [];
  const pending = data ? data.moderation.pending_posts + data.moderation.pending_replies : 0;

  return (
    <AdminShell role={user.role} title="Overview" subtitle="What needs attention across the platform.">
      {error && <ErrorBox message={error} />}
      {!data && !error && <p className="py-10 text-center text-slate-500">Loading…</p>}
      {data && (
        <>
          <section className="grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Key numbers">
            <Stat label="Users" value={data.users.total} hint={`${data.users.by_role.admin} admin · ${data.users.by_role.moderator} moderator`} to={isAdmin ? "/admin/users" : undefined} />
            <Stat label="Suspended" value={data.users.suspended} tone={data.users.suspended ? "amber" : undefined} to={isAdmin ? "/admin/users?status=suspended" : undefined} />
            <Stat label="Waiting for moderation" value={pending} hint={`${data.moderation.open_reports} open reports`} tone={pending ? "amber" : undefined} to="/community/moderation" />
            <Stat label="Records to recheck" value={needsReview.reduce((n, [, c]) => n + c.needs_review, 0)} tone={needsReview.length ? "amber" : undefined} />
          </section>

          {isAdmin && data.assistant && <AssistantStatus status={data.assistant} />}

          {isAdmin && (
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5" aria-labelledby="h-updates">
              <div className="min-w-0">
                <h2 id="h-updates" className="text-lg font-semibold text-slate-900">Scholarship updates</h2>
                <p className="mt-1 text-sm text-slate-600">
                  {data.scholarship_updates
                    ? `Last check ${timeAgo(data.scholarship_updates.started_at)}: ${data.scholarship_updates.added} added, ${data.scholarship_updates.redated} ${data.scholarship_updates.redated === 1 ? "new round" : "new rounds"}, ${data.scholarship_updates.closed} closed.`
                    : "Closed scholarships leave the site by themselves. New ones are found once an AI key is added."}
                </p>
              </div>
              <Link to="/admin/scholarship-updates" className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:border-indigo-400">
                Open
              </Link>
            </section>
          )}

          {isAdmin && (
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-lg font-semibold text-slate-900">Content health</h2>
              <p className="mt-1 text-sm text-slate-600">Records not yet verified against an official source, or past their review date.</p>
              <ul className="mt-4 divide-y divide-slate-100">
                {Object.entries(data.content).map(([key, c]) => (
                  <li key={key} className="flex items-center justify-between gap-3 py-2.5">
                    <Link to={`/admin/content/${key}`} className="min-w-0 truncate font-medium text-slate-800 hover:text-indigo-700">{c.label}</Link>
                    <span className="flex shrink-0 items-center gap-3 text-sm">
                      <span className="text-slate-500">{c.total}</span>
                      {c.needs_review > 0 ? (
                        <Link to={`/admin/content/${key}?review=1`} className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100">{c.needs_review} to recheck</Link>
                      ) : (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">Up to date</span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {isAdmin && data.recent_activity.length > 0 && (
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-slate-900">Recent activity</h2>
                <Link to="/admin/audit" className="text-sm font-medium text-indigo-700">Full audit log</Link>
              </div>
              <ul className="mt-3 space-y-2 text-sm">
                {data.recent_activity.map((a) => (
                  <li key={a.id} className="flex flex-wrap justify-between gap-x-3">
                    <span className="text-slate-800">
                      <b className="font-medium">{a.actor_email ?? "System"}</b> · {ACTION_LABELS[a.action] ?? a.action}
                      {a.target_type && <span className="text-slate-500"> ({a.target_type} {a.target_id})</span>}
                    </span>
                    <span className="text-slate-500">{timeAgo(a.created_at)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </AdminShell>
  );
}

function Stat({ label, value, hint, tone, to }: { label: string; value: number; hint?: string; tone?: "amber"; to?: string }) {
  const body = (
    <>
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-1 text-3xl font-bold ${tone === "amber" ? "text-amber-700" : "text-slate-900"}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </>
  );
  const cls = "block rounded-xl border border-slate-200 bg-white p-4";
  return to ? <Link to={to} className={`${cls} hover:border-indigo-300`}>{body}</Link> : <div className={cls}>{body}</div>;
}

/** Whether the study-abroad assistant is running, and whether an AI model writes its answers. */
function AssistantStatus({ status }: { status: NonNullable<AdminOverview["assistant"]> }) {
  const state = !status.running ? "off" : status.ai_enabled ? (status.last_error ? "error" : "ai") : "records";
  const tone = { off: "border-red-200 bg-red-50", error: "border-amber-200 bg-amber-50", ai: "border-emerald-200 bg-emerald-50", records: "border-sky-200 bg-sky-50" }[state];
  return (
    <section className={`rounded-xl border p-5 ${tone}`} aria-labelledby="h-assistant">
      <h2 id="h-assistant" className="text-lg font-semibold text-slate-900">Study-abroad assistant</h2>
      {state === "off" && <p className="mt-1 text-sm text-slate-700">The assistant isn't running. It starts with the server after a deploy; check the deploy log if it stays off.</p>}
      {state === "records" && (
        <p className="mt-1 text-sm text-slate-700">
          Running with basic answers straight from Beyond Borders' records. Connect a free Gemini key so it answers any question in full,
          checks the web and finds new scholarships automatically.{" "}
          <Link to="/admin/assistant" className="font-semibold text-avion-700 underline underline-offset-2">Connect a key</Link>
        </p>
      )}
      {state === "ai" && (
        <p className="mt-1 text-sm text-slate-700">
          Running with {status.provider}{status.model ? ` (${status.model})` : ""}.{" "}
          {status.web_search
            ? "Answers use students' matches and the platform's records, and the AI checks the web for anything newer."
            : "Answers are written by AI from students' matches and the platform's records."}
        </p>
      )}
      {state === "error" && (
        <p className="mt-1 text-sm text-slate-700">
          {status.provider} is set up, but the last call failed ({status.last_error}). Students still get answers from the records.{" "}
          <Link to="/admin/assistant" className="font-semibold text-avion-700 underline underline-offset-2">Check the key</Link>
        </p>
      )}
    </section>
  );
}
