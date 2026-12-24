import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api, type ScholarshipUpdatesInfo, type UpdateRun, type UpdateSettings, type User } from "../../api/client";
import { AdminShell, ErrorBox, timeAgo } from "./AdminShell";

const EVERY: { value: UpdateSettings["every_days"]; label: string }[] = [
  { value: 1, label: "Every day" },
  { value: 3, label: "Every 3 days" },
  { value: 7, label: "Every week" },
  { value: 14, label: "Every 2 weeks" },
];

const STATUS: Record<UpdateRun["status"], { label: string; cls: string }> = {
  running: { label: "Checking", cls: "bg-sky-100 text-sky-800" },
  done: { label: "Done", cls: "bg-emerald-50 text-emerald-700" },
  skipped: { label: "Needs an AI key", cls: "bg-amber-50 text-amber-800" },
  failed: { label: "Stopped", cls: "bg-red-50 text-red-700" },
};

const day = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "";
const dateTime = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";

/** Admin page for the automatic scholarship updates: status, settings, review queue and run history. */
export function AdminScholarshipUpdatesPage({ user }: { user: User }) {
  const [data, setData] = useState<ScholarshipUpdatesInfo | null>(null);
  const [form, setForm] = useState<UpdateSettings | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [saving, setSaving] = useState(false);
  const [starting, setStarting] = useState(false);
  const poll = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    try {
      const d = await api.adminScholarshipUpdates();
      setData(d);
      setForm((f) => f ?? d.settings);
      setError("");
      if (poll.current) clearTimeout(poll.current);
      // While a check runs, look again every few seconds until it finishes.
      if (d.running) poll.current = setTimeout(load, 5000);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void load();
    return () => {
      if (poll.current) clearTimeout(poll.current);
    };
  }, [load]);

  async function checkNow() {
    setStarting(true);
    setSaved("");
    try {
      await api.adminRunUpdates();
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setStarting(false);
    }
  }

  async function save() {
    if (!form) return;
    setSaving(true);
    setSaved("");
    try {
      const r = await api.adminSaveUpdateSettings(form);
      setForm(r.settings);
      setSaved("Settings saved.");
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function publish(id: number) {
    try {
      await api.adminPublishScholarship(id);
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const ready = data?.ai.ready ?? false;
  const aiName = data?.ai.provider ? data.ai.provider.split(" (")[0] : "The AI";
  const [watchText, setWatchText] = useState<string | null>(null);
  const changed = Boolean(form && data && JSON.stringify(form) !== JSON.stringify(data.settings));

  return (
    <AdminShell
      role={user.role}
      title="Scholarship updates"
      subtitle="New scholarships and next rounds, found on official websites."
      actions={
        <button
          type="button"
          onClick={checkNow}
          disabled={!ready || starting || data?.running}
          className="min-h-[44px] rounded-full bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {data?.running ? "Checking…" : "Check now"}
        </button>
      }
    >
      {error && <ErrorBox message={error} />}
      {!data && !error && <p className="py-10 text-center text-slate-500">Loading…</p>}
      {data && form && (
        <>
          {ready ? (
            <section className="rounded-xl border border-emerald-200 bg-emerald-50 p-5" aria-label="Status">
              <h2 className="text-lg font-semibold text-slate-900">
                {data.running ? "Checking for updates now" : form.enabled ? "Switched on" : "Paused"}
              </h2>
              <p className="mt-1 text-sm text-slate-700">
                {data.running
                  ? "Reading official pages and looking for new scholarships and next rounds. This usually takes 1 to 3 minutes; this page updates by itself."
                  : form.enabled
                    ? `${aiName} checks for updates ${EVERY.find((e) => e.value === data.settings.every_days)?.label.toLowerCase()}. Next check: ${data.next_run_at ? dateTime(data.next_run_at) : "soon"}.`
                    : "Automatic checks are paused. You can still press Check now."}
              </p>
              <p className="mt-2 text-sm text-slate-700">
                {data.ai.web
                  ? "It reads the official pages you watch and also searches the web for newly opened scholarships."
                  : `It reads the official pages you watch. ${aiName} can't search the web; a GEMINI_API_KEY (free), ANTHROPIC_API_KEY or XAI_API_KEY adds web search.`}
              </p>
            </section>
          ) : (
            <section className="rounded-xl border border-amber-200 bg-amber-50 p-5" aria-label="Status">
              <h2 className="text-lg font-semibold text-slate-900">Waiting for an AI key</h2>
              <p className="mt-1 text-sm text-slate-700">
                Closed scholarships already leave the site the day after their deadline. To also find new scholarships and next rounds,
                add <b>GEMINI_API_KEY</b> (free, from aistudio.google.com), <b>ANTHROPIC_API_KEY</b> (Claude) or <b>XAI_API_KEY</b> (Grok) in
                the Beyond Borders service's Environment settings on Render, then choose Save, rebuild, and deploy.
              </p>
            </section>
          )}

          <section className="grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Scholarship numbers">
            <Count label="Open or opening soon" value={data.counts.live_now} to="/scholarships" />
            <Count label="Closed and hidden" value={data.counts.closed_hidden} hint="Come back when a new round is found" />
            <Count label="Found automatically" value={data.counts.auto_total} />
            <Count label="Waiting for your review" value={data.counts.waiting_review} tone={data.counts.waiting_review ? "amber" : undefined} />
          </section>

          {data.waiting.length > 0 && (
            <section className="rounded-xl border border-amber-200 bg-white p-5" aria-labelledby="h-waiting">
              <h2 id="h-waiting" className="text-lg font-semibold text-slate-900">Waiting for your review</h2>
              <p className="mt-1 text-sm text-slate-600">Students can't see these yet. Check each one on its official page, then publish it.</p>
              <ul className="mt-3 divide-y divide-slate-100">
                {data.waiting.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <Link to={`/admin/content/scholarships/${s.id}`} className="font-medium text-slate-900 hover:text-indigo-700">{s.name}</Link>
                      <p className="text-xs text-slate-500">
                        {s.country} · closes {day(s.closing_date)} ·{" "}
                        <a href={s.official_application_url} target="_blank" rel="noopener noreferrer" className="underline">official page</a>
                      </p>
                    </div>
                    <button type="button" onClick={() => publish(s.id)} className="min-h-[40px] rounded-lg border border-indigo-300 bg-white px-4 text-sm font-semibold text-indigo-700 hover:bg-indigo-50">
                      Publish
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="rounded-xl border border-slate-200 bg-white p-5" aria-labelledby="h-settings">
            <h2 id="h-settings" className="text-lg font-semibold text-slate-900">Settings</h2>
            <div className="mt-4 grid gap-5 md:grid-cols-2">
              <label className="flex items-start gap-3 text-sm text-slate-800">
                <input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} className="mt-0.5 h-5 w-5 rounded border-slate-300" />
                <span>
                  <b className="font-medium">Check automatically</b>
                  <span className="block text-slate-500">Runs when the site is awake and a check is due.</span>
                </span>
              </label>
              <label className="text-sm text-slate-800">
                <span className="font-medium">How often</span>
                <select
                  value={form.every_days}
                  onChange={(e) => setForm({ ...form, every_days: Number(e.target.value) as UpdateSettings["every_days"] })}
                  className="mt-1 block min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3"
                >
                  {EVERY.map((e) => <option key={e.value} value={e.value}>{e.label}</option>)}
                </select>
              </label>
              <fieldset className="text-sm text-slate-800 md:col-span-2">
                <legend className="font-medium">New scholarships</legend>
                <label className="mt-2 flex items-start gap-3">
                  <input type="radio" name="publish" checked={form.publish === "direct"} onChange={() => setForm({ ...form, publish: "direct" })} className="mt-0.5 h-5 w-5" />
                  <span>Show them on the site straight away, labelled "Needs rechecking"</span>
                </label>
                <label className="mt-2 flex items-start gap-3">
                  <input type="radio" name="publish" checked={form.publish === "review"} onChange={() => setForm({ ...form, publish: "review" })} className="mt-0.5 h-5 w-5" />
                  <span>Hold them here until I publish them</span>
                </label>
              </fieldset>
              <label className="text-sm text-slate-800">
                <span className="font-medium">Most new scholarships per check</span>
                <select value={form.max_new} onChange={(e) => setForm({ ...form, max_new: Number(e.target.value) })} className="mt-1 block min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3">
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <label className="flex items-start gap-3 text-sm text-slate-800">
                <input type="checkbox" checked={form.check_next_rounds} onChange={(e) => setForm({ ...form, check_next_rounds: e.target.checked })} className="mt-0.5 h-5 w-5 rounded border-slate-300" />
                <span>
                  <b className="font-medium">Look for next rounds</b>
                  <span className="block text-slate-500">When a scholarship closes, check its official page for the next deadline and bring it back.</span>
                </span>
              </label>
            </div>
            <label className="mt-5 block text-sm text-slate-800">
              <span className="font-medium">Official pages to watch</span>
              <span className="block text-slate-500">
                One web address per line. New scholarship announcements on these pages are read each check. The Higher Education
                Commission's announcements are included to start with.
              </span>
              <textarea
                rows={3}
                value={watchText ?? form.watch_pages.join("\n")}
                onChange={(e) => {
                  setWatchText(e.target.value);
                  setForm({ ...form, watch_pages: e.target.value.split(/\s+/).map((x) => x.trim()).filter(Boolean).slice(0, 10) });
                }}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                spellCheck={false}
              />
            </label>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button type="button" onClick={save} disabled={!changed || saving} className="min-h-[44px] rounded-full bg-ink-900 px-5 text-sm font-semibold text-white disabled:opacity-40 dark:bg-avion-600">
                {saving ? "Saving…" : "Save settings"}
              </button>
              {saved && <p className="text-sm text-emerald-700" role="status">{saved}</p>}
              <p className="text-xs text-slate-500">With a paid key (Claude or Grok) each check costs a few US cents; Gemini's free plan costs nothing.</p>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5" aria-labelledby="h-runs">
            <h2 id="h-runs" className="text-lg font-semibold text-slate-900">Recent checks</h2>
            {data.runs.length === 0 ? (
              <p className="mt-2 text-sm text-slate-600">No checks yet. {ready ? "Press Check now to run the first one." : "The first one runs once an AI key is added."}</p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {data.runs.map((r) => (
                  <li key={r.id} className="py-3">
                    <details>
                      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-2">
                          <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS[r.status].cls}`}>{STATUS[r.status].label}</span>
                          <span className="text-sm text-slate-800">
                            {r.added} added · {r.redated} {r.redated === 1 ? "new round" : "new rounds"} · {r.closed} closed
                          </span>
                        </span>
                        <span className="text-xs text-slate-500">
                          {r.trigger === "admin" ? "Check now" : "Scheduled"} · {timeAgo(r.started_at)}
                        </span>
                      </summary>
                      {r.error && <p className="mt-2 text-sm text-amber-800">{r.error}</p>}
                      {r.notes.length > 0 && (
                        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700 marker:text-slate-400">
                          {r.notes.map((n, i) => <li key={i}>{n}</li>)}
                        </ul>
                      )}
                    </details>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </AdminShell>
  );
}

function Count({ label, value, hint, tone, to }: { label: string; value: number; hint?: string; tone?: "amber"; to?: string }) {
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
