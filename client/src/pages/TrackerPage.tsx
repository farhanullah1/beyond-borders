import { celebrate } from "../lib/celebrate";
import { useCallback, useEffect, useState, type DragEvent } from "react";
import {
  api,
  type Application,
  type TrackerMetrics,
  type TrackerOptions,
  type University,
} from "../api/client";
import { ApplicationEditor } from "../components/ApplicationEditor";

const URGENCY: Record<Application["urgency"], { tone: string; text: (d: number | null) => string } | null> = {
  none: null,
  done: null,
  passed: { tone: "bg-slate-200 text-slate-700", text: (d) => `Deadline passed ${Math.abs(d ?? 0)}d ago` },
  urgent: { tone: "bg-red-100 text-red-800", text: (d) => (d === 0 ? "Due today" : d === 1 ? "Due tomorrow" : `Due in ${d} days`) },
  soon: { tone: "bg-amber-100 text-amber-800", text: (d) => `Due in ${d} days` },
  later: { tone: "bg-emerald-50 text-emerald-800", text: (d) => `Due in ${d} days` },
};

const STAGE_TONE: Record<string, string> = {
  Accepted: "border-t-emerald-500",
  Rejected: "border-t-slate-400",
  Interview: "border-t-violet-500",
  "Under Review": "border-t-sky-500",
  Submitted: "border-t-sky-500",
};

function readView(): "board" | "list" {
  try {
    return localStorage.getItem("bb.tracker.view") === "list" ? "list" : "board";
  } catch {
    return "board";
  }
}

function DeadlineChip({ a }: { a: Application }) {
  const u = URGENCY[a.urgency];
  if (!u) return null;
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${u.tone}`}>{u.text(a.days_left)}</span>;
}

function AppCard({
  a,
  statuses,
  onOpen,
  onMove,
  draggable,
}: {
  a: Application;
  statuses: string[];
  onOpen: () => void;
  onMove: (status: string) => void;
  draggable: boolean;
}) {
  return (
    <div
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", String(a.id));
        e.dataTransfer.effectAllowed = "move";
      }}
      className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition hover:border-indigo-300"
    >
      <button type="button" onClick={onOpen} className="block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 rounded-lg">
        <p className="font-semibold leading-snug text-slate-900">{a.university_name}</p>
        <p className="mt-0.5 text-sm text-slate-600">{a.program_name}</p>
      </button>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <DeadlineChip a={a} />
        {a.checklist.length > 0 && (
          <span className="text-xs text-slate-500">
            {a.checklist_done}/{a.checklist.length} docs
          </span>
        )}
      </div>
      <label className="sr-only" htmlFor={`move-${a.id}`}>Move {a.university_name} to stage</label>
      <select
        id={`move-${a.id}`}
        value={a.status}
        onChange={(e) => onMove(e.target.value)}
        className="mt-2 w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
      >
        {statuses.map((s) => <option key={s}>{s}</option>)}
      </select>
    </div>
  );
}

export function TrackerPage() {
  const [apps, setApps] = useState<Application[]>([]);
  const [metrics, setMetrics] = useState<TrackerMetrics | null>(null);
  const [options, setOptions] = useState<TrackerOptions | null>(null);
  const [universities, setUniversities] = useState<University[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [view, setView] = useState<"board" | "list">(readView);
  const [editing, setEditing] = useState<Application | "new" | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const r = await api.getTracker();
    setApps(r.data);
    setMetrics(r.metrics);
  }, []);

  useEffect(() => {
    Promise.all([reload(), api.getTrackerOptions().then(setOptions), api.listUniversities().then((r) => setUniversities(r.data))])
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [reload]);

  function changeView(v: "board" | "list") {
    setView(v);
    try {
      localStorage.setItem("bb.tracker.view", v);
    } catch {
      /* storage unavailable: keep the choice for this visit only */
    }
  }

  async function move(id: number, status: string) {
    const before = apps;
    setApps(apps.map((a) => (a.id === id ? { ...a, status } : a))); // instant on screen
    try {
      await api.moveApplication(id, status);
      if (status === "Submitted" || status === "Accepted") celebrate();
      await reload(); // refresh dates, urgency and totals
    } catch (e) {
      setApps(before);
      setError((e as Error).message);
    }
  }

  function onDrop(e: DragEvent, status: string) {
    e.preventDefault();
    setDragOver(null);
    const id = Number(e.dataTransfer.getData("text/plain"));
    const app = apps.find((a) => a.id === id);
    if (app && app.status !== status) void move(id, status);
  }

  if (loading) return <p className="py-10 text-center text-slate-500" aria-live="polite">Loading your applications…</p>;

  const statuses = options?.statuses ?? [];
  const stat = (label: string, value: number, tone = "text-slate-900") => (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className={`text-2xl font-extrabold ${tone}`}>{value}</p>
      <p className="mt-0.5 text-xs font-medium text-slate-500">{label}</p>
    </div>
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">Application Tracker</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900 md:text-3xl">My applications</h1>
          <p className="mt-1 text-sm text-slate-600">Every application, deadline and document in one place.</p>
        </div>
        <button
          type="button"
          onClick={() => setEditing("new")}
          disabled={!options}
          className="min-h-[48px] rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          + Add application
        </button>
      </header>

      {error && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setError("")} className="font-semibold">Dismiss</button>
        </div>
      )}

      {metrics && (
        <section className="grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Summary">
          {stat("Applications", metrics.total)}
          {stat("In preparation", metrics.in_progress)}
          {stat("Sent", metrics.submitted, "text-sky-700")}
          {stat("Due within 7 days", metrics.urgent_deadlines, metrics.urgent_deadlines ? "text-red-600" : "text-slate-900")}
        </section>
      )}
      {metrics && metrics.missed_deadlines > 0 && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          {metrics.missed_deadlines} {metrics.missed_deadlines === 1 ? "application has" : "applications have"} passed the deadline without being sent.
          Update the stage, or check with the university whether late applications are possible.
        </p>
      )}

      {apps.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="font-semibold text-slate-800">No applications yet.</p>
          <p className="mt-1 text-sm text-slate-500">Add the universities you're applying to and we'll keep track of deadlines and documents.</p>
          <button type="button" onClick={() => setEditing("new")} className="mt-4 min-h-[48px] rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white">
            Add your first application
          </button>
        </div>
      ) : (
        <>
          <div className="flex gap-1 rounded-xl bg-slate-100 p-1 sm:inline-flex" role="tablist" aria-label="View">
            {(["board", "list"] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={view === v}
                onClick={() => changeView(v)}
                className={`min-h-[44px] flex-1 rounded-lg px-4 text-sm font-semibold sm:flex-none ${view === v ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600"}`}
              >
                {v === "board" ? "Board" : "List"}
              </button>
            ))}
          </div>

          {view === "board" ? (
            <>
              <p className="text-xs text-slate-500 lg:hidden">Swipe sideways to see every stage. Use the menu on a card to move it.</p>
              <p className="hidden text-xs text-slate-500 lg:block">Drag a card to another column, or use the menu on the card.</p>
              <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 lg:mx-0 lg:px-0" aria-label="Application board">
                {statuses.map((status) => {
                  const col = apps.filter((a) => a.status === status);
                  return (
                    <section
                      key={status}
                      aria-label={`${status}, ${col.length} applications`}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOver(status);
                      }}
                      onDragLeave={() => setDragOver((s) => (s === status ? null : s))}
                      onDrop={(e) => onDrop(e, status)}
                      className={`w-[82%] shrink-0 snap-start rounded-2xl border-t-4 bg-slate-100/80 p-3 sm:w-72 ${STAGE_TONE[status] ?? "border-t-indigo-500"} ${
                        dragOver === status ? "ring-2 ring-indigo-400" : ""
                      }`}
                    >
                      <h2 className="mb-2 flex items-center justify-between text-sm font-bold text-slate-800">
                        {status}
                        <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-slate-600">{col.length}</span>
                      </h2>
                      <div className="min-h-[80px] space-y-2">
                        {col.map((a) => (
                          <AppCard key={a.id} a={a} statuses={statuses} draggable onOpen={() => setEditing(a)} onMove={(s) => move(a.id, s)} />
                        ))}
                        {col.length === 0 && <p className="py-6 text-center text-xs text-slate-400">Nothing here</p>}
                      </div>
                    </section>
                  );
                })}
              </div>
            </>
          ) : (
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              {apps.map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    onClick={() => setEditing(a)}
                    className="grid w-full grid-cols-1 gap-1 p-4 text-left hover:bg-slate-50 focus:outline-none focus-visible:bg-indigo-50 md:grid-cols-[2fr_1fr_1fr_auto] md:items-center md:gap-4"
                  >
                    <span>
                      <span className="block font-semibold text-slate-900">{a.university_name}</span>
                      <span className="block text-sm text-slate-600">{a.program_name}</span>
                    </span>
                    <span className="text-sm text-slate-700">{a.status}</span>
                    <span className="text-sm text-slate-600">
                      {a.application_deadline ? new Date(`${a.application_deadline}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "No deadline"}
                    </span>
                    <span><DeadlineChip a={a} /></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {editing && options && (
        <ApplicationEditor
          options={options}
          universities={universities}
          existing={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await reload();
          }}
          onDeleted={async () => {
            setEditing(null);
            await reload();
          }}
        />
      )}
    </div>
  );
}
