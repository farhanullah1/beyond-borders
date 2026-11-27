import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api, type AdminUser, type Paged, type Role, type User } from "../../api/client";
import { AdminShell, ErrorBox, Pager, timeAgo } from "./AdminShell";

const ROLE_HELP: Record<Role, string> = {
  student: "Normal account",
  moderator: "Can review community posts",
  admin: "Full control of the platform",
};

export function AdminUsersPage({ user }: { user: User }) {
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState<Paged<AdminUser> | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [search, setSearch] = useState(params.get("q") ?? "");
  const q = params.get("q") ?? "";
  const role = params.get("role") ?? "";
  const status = params.get("status") ?? "";
  const page = Number(params.get("page") ?? 1) || 1;

  function load() {
    api.adminUsers({ q, role, status, page }).then(setData).catch((e: Error) => setError(e.message));
  }
  useEffect(load, [q, role, status, page]); // eslint-disable-line react-hooks/exhaustive-deps

  function update(next: Record<string, string | null>) {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) (v ? p.set(k, v) : p.delete(k));
    if (!("page" in next)) p.delete("page");
    setParams(p);
  }

  async function run(id: number, fn: () => Promise<unknown>, msg: string) {
    setBusy(id);
    setError("");
    setNotice("");
    try {
      await fn();
      setNotice(msg);
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  function changeRole(u: AdminUser, next: Role) {
    if (next === u.role) return;
    if (!window.confirm(`Make ${u.email} a ${next}? (${ROLE_HELP[next]})`)) return;
    void run(u.id, () => api.adminSetRole(u.id, next), `${u.email} is now a ${next}.`);
  }

  function suspend(u: AdminUser) {
    const reason = window.prompt(`Why are you suspending ${u.email}? (kept in the audit log)`);
    if (!reason) return;
    void run(u.id, () => api.adminSuspend(u.id, reason), `${u.email} was suspended and logged out everywhere.`);
  }

  return (
    <AdminShell role={user.role} title="Users & roles" subtitle="Give team members a role, or suspend accounts that break the rules.">
      {error && <ErrorBox message={error} />}
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

      <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); update({ q: search.trim() || null }); }}>
        <label htmlFor="user-search" className="sr-only">Search users</label>
        <input id="user-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or email…" className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm" />
        <label htmlFor="user-role" className="sr-only">Role</label>
        <select id="user-role" value={role} onChange={(e) => update({ role: e.target.value || null })} className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm">
          <option value="">All roles</option><option value="student">Students</option><option value="moderator">Moderators</option><option value="admin">Admins</option>
        </select>
        <label htmlFor="user-status" className="sr-only">Status</label>
        <select id="user-status" value={status} onChange={(e) => update({ status: e.target.value || null })} className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm">
          <option value="">Any status</option><option value="active">Active</option><option value="suspended">Suspended</option>
        </select>
        <button className="min-h-[44px] rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white">Search</button>
      </form>

      {!data && !error && <p className="py-10 text-center text-slate-500">Loading…</p>}
      {data && (
        <ul className="space-y-3">
          {data.items.map((u) => {
            const self = u.id === user.id;
            return (
              <li key={u.id} className={`rounded-2xl border bg-white p-4 ${u.is_suspended ? "border-red-200" : "border-slate-200"}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900">{u.full_name} {self && <span className="text-xs font-medium text-indigo-700">(you)</span>}</p>
                    <p className="truncate text-sm text-slate-600">{u.email}</p>
                    <p className="mt-1 text-xs text-slate-500">Joined {timeAgo(u.created_at)} · last login {timeAgo(u.last_login_at)}</p>
                    {u.is_suspended && <p className="mt-1 text-sm text-red-700">Suspended: {u.suspended_reason}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label htmlFor={`role-${u.id}`} className="sr-only">Role for {u.email}</label>
                    <select id={`role-${u.id}`} value={u.role} disabled={self || busy === u.id} onChange={(e) => changeRole(u, e.target.value as Role)} className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm disabled:opacity-60">
                      <option value="student">Student</option><option value="moderator">Moderator</option><option value="admin">Admin</option>
                    </select>
                    {!self && (u.is_suspended ? (
                      <button type="button" disabled={busy === u.id} onClick={() => run(u.id, () => api.adminRestore(u.id), `${u.email} can log in again.`)} className="min-h-[44px] rounded-xl border border-emerald-300 px-4 text-sm font-semibold text-emerald-800">Restore</button>
                    ) : (
                      <button type="button" disabled={busy === u.id} onClick={() => suspend(u)} className="min-h-[44px] rounded-xl border border-red-200 px-4 text-sm font-semibold text-red-700 hover:bg-red-50">Suspend</button>
                    ))}
                  </div>
                </div>
              </li>
            );
          })}
          {data.items.length === 0 && <li className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">No users match.</li>}
        </ul>
      )}
      {data && <Pager page={data.page} total={data.total} pageSize={data.page_size} onPage={(p) => update({ page: String(p) })} />}
    </AdminShell>
  );
}
