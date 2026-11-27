import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api, ApiError, type AdminContentType, type AdminField, type AdminRecord, type User } from "../../api/client";
import { AdminShell, ErrorBox, humanize } from "./AdminShell";
import { loadTypes } from "./AdminContentPage";

type FormValues = Record<string, string | boolean>;

function toForm(fields: AdminField[], item: AdminRecord | null): FormValues {
  const v: FormValues = {};
  for (const f of fields) {
    const raw = item?.[f.name];
    if (f.kind === "bool") v[f.name] = Boolean(raw);
    else if (f.kind === "json") v[f.name] = raw == null ? "" : JSON.stringify(raw, null, 2);
    else v[f.name] = raw == null ? "" : String(raw);
  }
  return v;
}

// Converts the form back to the API shape. Returns field errors for anything that can't be sent.
function fromForm(fields: AdminField[], values: FormValues, original: FormValues | null) {
  const data: Record<string, unknown> = {};
  const errors: Record<string, string> = {};
  for (const f of fields) {
    const val = values[f.name];
    if (original && val === original[f.name]) continue; // only send what changed
    if (f.kind === "bool") {
      data[f.name] = Boolean(val);
      continue;
    }
    const text = String(val ?? "").trim();
    if (text === "") {
      if (f.required && f.kind !== "json") errors[f.name] = "This field is required.";
      else data[f.name] = f.kind === "string" || f.kind === "text" || f.kind === "url" ? "" : null;
      if (f.kind === "json" && f.required) data[f.name] = [];
      continue;
    }
    if (f.kind === "json") {
      try {
        data[f.name] = JSON.parse(text);
      } catch {
        errors[f.name] = "This isn't valid JSON. Check brackets, quotes and commas.";
      }
    } else if (f.kind === "int" || f.kind === "float" || f.kind === "ref") {
      const n = Number(text);
      if (!Number.isFinite(n) || ((f.kind === "int" || f.kind === "ref") && !Number.isInteger(n))) errors[f.name] = "Enter a number.";
      else data[f.name] = n;
    } else {
      data[f.name] = text;
    }
  }
  return { data, errors };
}

export function AdminRecordPage({ user }: { user: User }) {
  const { type: typeKey = "", id: rawId = "" } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const isNew = rawId === "new";
  const id = isNew ? null : Number(rawId);

  const [types, setTypes] = useState<AdminContentType[] | null>(null);
  const [item, setItem] = useState<AdminRecord | null>(null);
  const [values, setValues] = useState<FormValues>({});
  const [original, setOriginal] = useState<FormValues | null>(null);
  const [refOptions, setRefOptions] = useState<Record<string, { id: number; label: string }[]>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const type = types?.find((t) => t.key === typeKey) ?? null;
  const children = useMemo(() => (types ?? []).filter((t) => t.parent?.type === typeKey), [types, typeKey]);

  useEffect(() => {
    loadTypes().then(setTypes).catch((e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!type) return;
    setError("");
    setNotice("");
    setFieldErrors({});
    for (const f of type.fields.filter((x) => x.kind === "ref" && x.ref)) {
      api.adminOptions(f.ref!).then((r) => setRefOptions((o) => ({ ...o, [f.name]: r.options }))).catch(() => undefined);
    }
    if (isNew) {
      const blank = toForm(type.fields, null);
      if (type.parent && params.get("parent")) blank[type.parent.field] = params.get("parent")!;
      setItem(null);
      setValues(blank);
      setOriginal(null);
    } else if (id) {
      api
        .adminGet(type.key, id)
        .then((r) => {
          setItem(r.item);
          const v = toForm(type.fields, r.item);
          setValues(v);
          setOriginal(v);
        })
        .catch((e: Error) => setError(e.message));
    }
  }, [type, id, isNew, params]);

  const dirty = original ? JSON.stringify(values) !== JSON.stringify(original) : true;

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!type) return;
    const { data, errors } = fromForm(type.fields, values, isNew ? null : original);
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      setError("Please fix the highlighted fields.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (isNew) {
        const r = await api.adminCreate(type.key, data);
        navigate(`/admin/content/${type.key}/${r.item.id}`, { replace: true });
        setNotice(`${type.singular} created.`);
      } else if (id) {
        const r = await api.adminUpdate(type.key, id, data);
        setItem(r.item);
        const v = toForm(type.fields, r.item);
        setValues(v);
        setOriginal(v);
        setNotice("Saved. The change is live.");
      }
    } catch (err) {
      setError((err as Error).message);
      if (err instanceof ApiError) setFieldErrors(Object.fromEntries(Object.entries(err.fields).map(([k, v]) => [k, v[0]])));
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    if (!type || !id) return;
    setBusy(true);
    try {
      const r = await api.adminVerify(type.key, id);
      setItem(r.item);
      const v = toForm(type.fields, r.item);
      setValues(v);
      setOriginal(v);
      setNotice("Marked as verified today. Next review set for 6 months from now.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!type || !id) return;
    const label = String(item?.[type.title_field] ?? `#${id}`);
    if (!window.confirm(`Delete "${label}"? Linked records may be deleted too. A copy is kept in the audit log.`)) return;
    setBusy(true);
    try {
      await api.adminDelete(type.key, id);
      navigate(`/admin/content/${type.key}`, { replace: true });
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  if (types && !type) return <AdminShell role={user.role} title="Not found"><ErrorBox message="Unknown content type." /></AdminShell>;
  if (!type) return <p className="py-10 text-center text-slate-500">Loading…</p>;

  const title = isNew ? `New ${type.singular.toLowerCase()}` : String(item?.[type.title_field] ?? "Loading…");
  const hasVerify = type.fields.some((f) => f.name === "verification_status");

  return (
    <AdminShell role={user.role} title={title} subtitle={type.label}>
      <Link to={`/admin/content/${type.key}`} className="text-sm font-medium text-indigo-700">← Back to {type.label.toLowerCase()}</Link>
      {error && <ErrorBox message={error} />}
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

      {!isNew && item && children.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {children.map((c) => (
            <Link key={c.key} to={`/admin/content/${c.key}?parent=${item.id}`} className="inline-flex min-h-[40px] items-center rounded-full border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:border-indigo-300">
              {c.label} →
            </Link>
          ))}
        </div>
      )}

      {(isNew || item) && (
        <form onSubmit={save} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-4 md:p-6" noValidate>
          <div className="grid gap-4 md:grid-cols-2">
            {type.fields.map((f) => (
              <FieldInput
                key={f.name}
                field={f}
                value={values[f.name]}
                error={fieldErrors[f.name]}
                options={refOptions[f.name]}
                onChange={(v) => setValues((s) => ({ ...s, [f.name]: v }))}
              />
            ))}
          </div>
          <div className="sticky bottom-16 flex flex-wrap gap-2 border-t border-slate-100 bg-white pt-4 lg:bottom-0">
            <button disabled={busy || !dirty} className="min-h-[44px] rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white disabled:opacity-50">
              {busy ? "Saving…" : isNew ? "Create" : "Save changes"}
            </button>
            {!isNew && hasVerify && (
              <button type="button" disabled={busy || dirty} onClick={verify} title={dirty ? "Save your changes first" : undefined} className="min-h-[44px] rounded-xl border border-emerald-300 bg-emerald-50 px-4 text-sm font-semibold text-emerald-800 disabled:opacity-50">
                Mark verified today
              </button>
            )}
          </div>
        </form>
      )}

      {!isNew && item && (
        <section className="rounded-2xl border border-red-200 bg-white p-4 md:p-6">
          <h2 className="font-semibold text-red-800">Delete this {type.singular.toLowerCase()}</h2>
          <p className="mt-1 text-sm text-slate-600">Removes it from the site straight away. Linked records may be removed too. A full copy is kept in the audit log.</p>
          <button type="button" disabled={busy} onClick={remove} className="mt-3 min-h-[44px] rounded-xl border border-red-300 px-4 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">
            Delete {type.singular.toLowerCase()}
          </button>
        </section>
      )}
    </AdminShell>
  );
}

function FieldInput({ field: f, value, error, options, onChange }: {
  field: AdminField;
  value: string | boolean | undefined;
  error?: string;
  options?: { id: number; label: string }[];
  onChange: (v: string | boolean) => void;
}) {
  const id = `f-${f.name}`;
  const wide = f.kind === "text" || f.kind === "json";
  const base = `w-full rounded-xl border bg-white px-3 text-sm ${error ? "border-red-400" : "border-slate-300"}`;
  const label = (
    <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-800">
      {humanize(f.name)} {f.required && f.kind !== "bool" && <span className="text-red-600" aria-hidden="true">*</span>}
      {f.kind === "json" && <span className="ml-1 font-normal text-slate-500">(JSON)</span>}
    </label>
  );
  let input;
  if (f.kind === "bool") {
    return (
      <label className="flex min-h-[44px] items-center gap-3 text-sm font-medium text-slate-800">
        <input id={id} type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5" />
        {humanize(f.name)}
      </label>
    );
  } else if (f.options) {
    input = (
      <select id={id} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} className={`${base} min-h-[44px]`}>
        {!f.required && <option value="">—</option>}
        {f.options.map((o) => <option key={o}>{o}</option>)}
      </select>
    );
  } else if (f.kind === "ref") {
    input = (
      <select id={id} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} className={`${base} min-h-[44px]`}>
        <option value="">{f.required ? "Choose…" : "— none —"}</option>
        {(options ?? []).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
    );
  } else if (wide) {
    input = <textarea id={id} rows={f.kind === "json" ? 6 : 4} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} className={`${base} py-2 ${f.kind === "json" ? "font-mono text-xs" : ""}`} maxLength={f.max} />;
  } else {
    const type = f.kind === "date" ? "date" : f.kind === "url" ? "url" : f.kind === "int" || f.kind === "float" ? "number" : "text";
    input = (
      <input
        id={id}
        type={type}
        step={f.kind === "float" ? "any" : undefined}
        inputMode={f.kind === "int" ? "numeric" : f.kind === "float" ? "decimal" : undefined}
        value={String(value ?? "")}
        maxLength={f.max}
        onChange={(e) => onChange(e.target.value)}
        className={`${base} min-h-[44px]`}
      />
    );
  }
  return (
    <div className={wide ? "md:col-span-2" : undefined}>
      {label}
      {input}
      {error && <p className="mt-1 text-sm text-red-700">{error}</p>}
      {f.kind === "url" && !error && <p className="mt-1 text-xs text-slate-500">Use the official source (https://…).</p>}
    </div>
  );
}
