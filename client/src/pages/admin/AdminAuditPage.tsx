import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api, type AuditEntry, type Paged, type User } from "../../api/client";
import { ACTION_LABELS, AdminShell, ErrorBox, Pager } from "./AdminShell";

const GROUPS = [
  { value: "", label: "Everything" },
  { value: "auth", label: "Logins & sign-ups" },
  { value: "admin", label: "Roles & suspensions" },
  { value: "content", label: "Content changes" },
  { value: "community", label: "Moderation" },
];

export function AdminAuditPage({ user }: { user: User }) {
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState<Paged<AuditEntry> | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const [actor, setActor] = useState(params.get("actor") ?? "");
  const group = params.get("group") ?? "";
  const action = params.get("action") ?? "";
  const page = Number(params.get("page") ?? 1) || 1;

  useEffect(() => {
    setData(null);
    api.adminAudit({ group, action, actor: params.get("actor") ?? "", page }).then(setData).catch((e: Error) => setError(e.message));
  }, [group, action, page, params]);

  function update(next: Record<string, string | null>) {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) (v ? p.set(k, v) : p.delete(k));
    if (!("page" in next)) p.delete("page");
    setParams(p);
  }

  return (
    <AdminShell role={user.role} title="Audit log" subtitle="A permanent record of sign-ins, role changes, content edits and moderation. Nobody can edit or delete entries from the console.">
      {error && <ErrorBox message={error} />}
      <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); update({ actor: actor.trim() || null }); }}>
        <label htmlFor="audit-group" className="sr-only">Type of activity</label>
        <select id="audit-group" value={group} onChange={(e) => update({ group: e.target.value || null, action: null })} className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm">
          {GROUPS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
        </select>
        <label htmlFor="audit-actor" className="sr-only">Who</label>
        <input id="audit-actor" value={actor} onChange={(e) => setActor(e.target.value)} placeholder="Filter by email…" className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm" />
        <button className="min-h-[44px] rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white">Filter</button>
      </form>

      {!data && !error && <p className="py-10 text-center text-slate-500">Loading…</p>}
      {data && (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {data.items.map((a) => {
            const bad = a.action === "auth.login_failed" || a.action === "auth.login_blocked" || a.action.endsWith("deleted") || a.action === "admin.user_suspended";
            return (
              <li key={a.id} className="px-4 py-3">
                <button type="button" onClick={() => setOpen(open === a.id ? null : a.id)} aria-expanded={open === a.id} className="flex w-full flex-wrap items-start justify-between gap-x-3 gap-y-1 text-left">
                  <span className="min-w-0 text-sm">
                    <span className={`mr-2 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${bad ? "bg-red-50 text-red-700" : "bg-slate-100 text-slate-700"}`}>{ACTION_LABELS[a.action] ?? a.action}</span>
                    <span className="text-slate-800">{a.actor_email ?? "Unknown"}</span>
                    {a.target_type && <span className="text-slate-500"> → {a.target_type} #{a.target_id}</span>}
                    {typeof a.details?.title === "string" && <span className="text-slate-500"> “{a.details.title}”</span>}
                  </span>
                  <span className="shrink-0 text-xs text-slate-500">{new Date(a.created_at).toLocaleString()}</span>
                </button>
                {open === a.id && (
                  <div className="mt-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                    <p>IP address: {a.ip ?? "unknown"}</p>
                    {a.details && <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-words font-mono">{JSON.stringify(a.details, null, 2)}</pre>}
                  </div>
                )}
              </li>
            );
          })}
          {data.items.length === 0 && <li className="p-8 text-center text-sm text-slate-500">No activity matches.</li>}
        </ul>
      )}
      {data && <Pager page={data.page} total={data.total} pageSize={data.page_size} onPage={(p) => update({ page: String(p) })} />}
    </AdminShell>
  );
}
