import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { api, type AdminContentType, type AdminRecord, type Paged, type User } from "../../api/client";
import { AdminShell, ErrorBox, Pager } from "./AdminShell";

let typesCache: AdminContentType[] | null = null;
export async function loadTypes(force = false) {
  if (!typesCache || force) typesCache = (await api.adminContentTypes()).types;
  return typesCache;
}

export function AdminContentPage({ user }: { user: User }) {
  const { type } = useParams();
  return type ? <RecordList user={user} typeKey={type} /> : <TypeIndex user={user} />;
}

function TypeIndex({ user }: { user: User }) {
  const [types, setTypes] = useState<AdminContentType[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    loadTypes(true).then(setTypes).catch((e: Error) => setError(e.message));
  }, []);
  const groups = useMemo(() => {
    const g: Record<string, AdminContentType[]> = {};
    for (const t of types ?? []) (g[t.group] ??= []).push(t);
    return g;
  }, [types]);

  return (
    <AdminShell role={user.role} title="Content" subtitle="Everything students see on the site. Changes go live immediately.">
      {error && <ErrorBox message={error} />}
      {!types && !error && <p className="py-10 text-center text-slate-500">Loading…</p>}
      <div className="space-y-6">
        {Object.entries(groups).map(([group, list]) => (
          <section key={group}>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-slate-500">{group}</h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((t) => (
                <li key={t.key}>
                  <Link to={`/admin/content/${t.key}`} className="block h-full rounded-2xl border border-slate-200 bg-white p-4 hover:border-indigo-300">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-semibold text-slate-900">{t.label}</span>
                      <span className="text-sm text-slate-500">{t.count}</span>
                    </div>
                    <p className="mt-1 text-sm text-slate-600">{t.description}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </AdminShell>
  );
}

function RecordList({ user, typeKey }: { user: User; typeKey: string }) {
  const [params, setParams] = useSearchParams();
  const [type, setType] = useState<AdminContentType | null>(null);
  const [data, setData] = useState<Paged<AdminRecord> | null>(null);
  const [parents, setParents] = useState<{ id: number; label: string }[]>([]);
  const [error, setError] = useState("");
  const [search, setSearch] = useState(params.get("q") ?? "");

  const q = params.get("q") ?? "";
  const page = Number(params.get("page") ?? 1) || 1;
  const review = params.get("review") === "1";
  const parent = Number(params.get("parent")) || null;

  useEffect(() => {
    setError("");
    loadTypes()
      .then((all) => {
        const t = all.find((x) => x.key === typeKey) ?? null;
        setType(t);
        if (!t) setError("Unknown content type.");
        else if (t.parent) api.adminOptions(t.parent.type).then((r) => setParents(r.options)).catch(() => setParents([]));
      })
      .catch((e: Error) => setError(e.message));
  }, [typeKey]);

  useEffect(() => {
    setData(null);
    api.adminList(typeKey, { q, page, review, parent }).then(setData).catch((e: Error) => setError(e.message));
  }, [typeKey, q, page, review, parent]);

  function update(next: Record<string, string | null>) {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) (v ? p.set(k, v) : p.delete(k));
    if (!("page" in next)) p.delete("page");
    setParams(p);
  }

  const hasVerification = type?.fields.some((f) => f.name === "verification_status");
  const newLink = `/admin/content/${typeKey}/new${parent ? `?parent=${parent}` : ""}`;

  return (
    <AdminShell
      role={user.role}
      title={type?.label ?? "Content"}
      subtitle={type?.description}
      actions={type && <Link to={newLink} className="inline-flex min-h-[44px] items-center rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700">+ Add {type.singular.toLowerCase()}</Link>}
    >
      <Link to="/admin/content" className="text-sm font-medium text-indigo-700">← All content</Link>
      {error && <ErrorBox message={error} />}

      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          update({ q: search.trim() || null });
        }}
      >
        <label className="sr-only" htmlFor="admin-search">Search</label>
        <input id="admin-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search…" className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm" />
        {type?.parent && (
          <>
            <label className="sr-only" htmlFor="admin-parent">Filter by parent</label>
            <select id="admin-parent" value={parent ?? ""} onChange={(e) => update({ parent: e.target.value || null })} className="min-h-[44px] min-w-0 rounded-xl border border-slate-300 bg-white px-3 text-sm sm:max-w-xs">
              <option value="">All</option>
              {parents.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </>
        )}
        <button className="min-h-[44px] rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white">Search</button>
      </form>
      {hasVerification && (
        <label className="inline-flex min-h-[44px] items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={review} onChange={(e) => update({ review: e.target.checked ? "1" : null })} className="h-4 w-4" />
          Only show records that need rechecking
        </label>
      )}

      {!data && !error && <p className="py-10 text-center text-slate-500">Loading…</p>}
      {data && data.items.length === 0 && <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">Nothing here yet.</p>}
      {data && type && data.items.length > 0 && (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {data.items.map((r) => {
            const status = typeof r.verification_status === "string" ? r.verification_status : null;
            const overdue = typeof r.next_review_date === "string" && r.next_review_date < new Date().toISOString().slice(0, 10);
            return (
              <li key={r.id}>
                <Link to={`/admin/content/${typeKey}/${r.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50">
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-slate-900">{String(r[type.title_field] ?? `#${r.id}`)}</span>
                    {type.subtitle_field && r[type.subtitle_field] != null && (
                      <span className="block truncate text-sm text-slate-500">{String(r[type.subtitle_field])}</span>
                    )}
                  </span>
                  {status && (
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${status === "Verified" && !overdue ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
                      {overdue && status === "Verified" ? "Review due" : status}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {data && <Pager page={data.page} total={data.total} pageSize={data.page_size} onPage={(p) => update({ page: String(p) })} />}
    </AdminShell>
  );
}
