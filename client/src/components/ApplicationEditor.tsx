import { celebrate } from "../lib/celebrate";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ApiError,
  api,
  type Application,
  type ApplicationInput,
  type ChecklistItem,
  type TrackerOptions,
  type University,
} from "../api/client";

const inputClass =
  "w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200";
const labelClass = "mb-1 block text-xs font-medium text-slate-600";

interface Props {
  options: TrackerOptions;
  universities: University[];
  existing: Application | null; // null = add new
  onClose: () => void;
  onSaved: (app: Application) => void;
  onDeleted: (id: number) => void;
}

const OTHER = "other";

export function ApplicationEditor({ options, universities, existing, onClose, onSaved, onDeleted }: Props) {
  const [uniChoice, setUniChoice] = useState<string>(
    existing ? (existing.university_id ? String(existing.university_id) : OTHER) : ""
  );
  const [form, setForm] = useState({
    custom_university_name: existing?.custom_university_name ?? "",
    program_name: existing?.program_name ?? "",
    degree_level: existing?.degree_level ?? "Master's",
    status: existing?.status ?? "Planning",
    application_deadline: existing?.application_deadline ?? "",
    scholarship_deadline: existing?.scholarship_deadline ?? "",
    interview_status: existing?.interview_status ?? "Not scheduled",
    admission_decision: existing?.admission_decision ?? "Pending",
    portal_url: existing?.portal_url ?? "",
    application_fee_paid: existing?.application_fee_paid ?? false,
    notes: existing?.notes ?? "",
  });
  const [checklist, setChecklist] = useState<ChecklistItem[]>(existing?.checklist ?? options.default_checklist);
  const [newItem, setNewItem] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const dialogRef = useRef<HTMLDivElement>(null);
  const firstFieldRef = useRef<HTMLSelectElement>(null);

  // Focus the first field, close on Escape, and stop the page behind from scrolling.
  useEffect(() => {
    firstFieldRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });
  const fieldError = (k: string) =>
    fieldErrors[k]?.[0] ? <p className="mt-1 text-xs text-red-600">{fieldErrors[k][0]}</p> : null;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setFieldErrors({});
    const body: ApplicationInput = {
      ...form,
      university_id: uniChoice && uniChoice !== OTHER ? Number(uniChoice) : null,
      custom_university_name: uniChoice === OTHER ? form.custom_university_name : null,
      checklist,
    };
    try {
      const r = existing ? await api.updateApplication(existing.id, body) : await api.createApplication(body);
      if ((r.data.status === "Submitted" || r.data.status === "Accepted") && existing?.status !== r.data.status) celebrate();
      onSaved(r.data);
    } catch (err) {
      setError((err as Error).message);
      if (err instanceof ApiError) setFieldErrors(err.fields);
    } finally {
      setBusy(false);
    }
  }

  async function onDelete() {
    if (!existing || !window.confirm(`Delete your application to ${existing.university_name}? This can't be undone.`)) return;
    setBusy(true);
    try {
      await api.deleteApplication(existing.id);
      onDeleted(existing.id);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  function addItem() {
    const name = newItem.trim();
    if (!name || checklist.some((c) => c.name.toLowerCase() === name.toLowerCase())) return;
    setChecklist([...checklist, { name, done: false }]);
    setNewItem("");
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="editor-title">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-slate-900/50" onClick={onClose} />
      <div
        ref={dialogRef}
        className="relative flex max-h-[92vh] w-full max-w-2xl flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 id="editor-title" className="text-lg font-bold text-slate-900">
            {existing ? "Edit application" : "Add an application"}
          </h2>
          <button type="button" onClick={onClose} className="flex h-11 w-11 items-center justify-center rounded-full text-xl text-slate-500 hover:bg-slate-100" aria-label="Close">
            ×
          </button>
        </div>

        <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="e-uni" className={labelClass}>University</label>
                <select id="e-uni" ref={firstFieldRef} value={uniChoice} onChange={(e) => setUniChoice(e.target.value)} className={inputClass} required>
                  <option value="" disabled>Choose a university</option>
                  {universities.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.country})</option>)}
                  <option value={OTHER}>Another university (type the name)</option>
                </select>
              </div>
              {uniChoice === OTHER && (
                <div className="sm:col-span-2">
                  <label htmlFor="e-custom" className={labelClass}>University name</label>
                  <input id="e-custom" value={form.custom_university_name} onChange={set("custom_university_name")} maxLength={255} className={inputClass} required />
                  {fieldError("custom_university_name")}
                </div>
              )}
              <div className="sm:col-span-2">
                <label htmlFor="e-prog" className={labelClass}>Programme</label>
                <input id="e-prog" value={form.program_name} onChange={set("program_name")} maxLength={255} placeholder="e.g. M.Sc. Informatics" className={inputClass} required />
                {fieldError("program_name")}
              </div>
              <div>
                <label htmlFor="e-level" className={labelClass}>Level</label>
                <select id="e-level" value={form.degree_level} onChange={set("degree_level")} className={inputClass}>
                  {options.degree_levels.map((v) => <option key={v}>{v}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="e-status" className={labelClass}>Stage</label>
                <select id="e-status" value={form.status} onChange={set("status")} className={inputClass}>
                  {options.statuses.map((v) => <option key={v}>{v}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="e-deadline" className={labelClass}>Application deadline</label>
                <input id="e-deadline" type="date" value={form.application_deadline} onChange={set("application_deadline")} className={inputClass} />
                {fieldError("application_deadline")}
              </div>
              <div>
                <label htmlFor="e-sdeadline" className={labelClass}>Scholarship deadline (if any)</label>
                <input id="e-sdeadline" type="date" value={form.scholarship_deadline} onChange={set("scholarship_deadline")} className={inputClass} />
                {fieldError("scholarship_deadline")}
              </div>
              <div>
                <label htmlFor="e-interview" className={labelClass}>Interview</label>
                <select id="e-interview" value={form.interview_status} onChange={set("interview_status")} className={inputClass}>
                  {options.interview_statuses.map((v) => <option key={v}>{v}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="e-decision" className={labelClass}>Decision</label>
                <select id="e-decision" value={form.admission_decision} onChange={set("admission_decision")} className={inputClass}>
                  {options.decisions.map((v) => <option key={v}>{v}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="e-portal" className={labelClass}>Application portal link</label>
                <input id="e-portal" type="url" value={form.portal_url} onChange={set("portal_url")} placeholder="https://" className={inputClass} />
                {fieldError("portal_url")}
              </div>
              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-slate-700 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={form.application_fee_paid}
                  onChange={(e) => setForm({ ...form, application_fee_paid: e.target.checked })}
                  className="h-5 w-5 rounded border-slate-300 text-indigo-600"
                />
                Application fee paid
              </label>
            </div>

            <fieldset>
              <legend className="text-sm font-semibold text-slate-900">
                Documents ({checklist.filter((c) => c.done).length} of {checklist.length} ready)
              </legend>
              <ul className="mt-2 space-y-1">
                {checklist.map((item, i) => (
                  <li key={item.name} className="flex items-center gap-2">
                    <label className="flex min-h-[44px] flex-1 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-slate-50">
                      <input
                        type="checkbox"
                        checked={item.done}
                        onChange={() => setChecklist(checklist.map((c, j) => (j === i ? { ...c, done: !c.done } : c)))}
                        className="h-5 w-5 rounded border-slate-300 text-indigo-600"
                      />
                      <span className={`text-sm ${item.done ? "text-slate-500 line-through" : "text-slate-800"}`}>{item.name}</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setChecklist(checklist.filter((_, j) => j !== i))}
                      className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                      aria-label={`Remove ${item.name}`}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex gap-2">
                <label htmlFor="e-new-item" className="sr-only">Add a document</label>
                <input
                  id="e-new-item"
                  value={newItem}
                  onChange={(e) => setNewItem(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addItem();
                    }
                  }}
                  maxLength={120}
                  placeholder="Add a document, e.g. APS certificate"
                  className={`${inputClass} min-w-0 flex-1`}
                />
                <button type="button" onClick={addItem} className="min-h-[48px] rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:border-indigo-400">
                  Add
                </button>
              </div>
            </fieldset>

            <div>
              <label htmlFor="e-notes" className={labelClass}>Notes</label>
              <textarea id="e-notes" value={form.notes} onChange={set("notes")} rows={3} maxLength={4000} className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200" />
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            {existing ? (
              <button type="button" onClick={onDelete} disabled={busy} className="min-h-[48px] rounded-xl px-4 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60">
                Delete application
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button type="button" onClick={onClose} className="min-h-[48px] flex-1 rounded-xl border border-slate-300 px-5 text-sm font-semibold text-slate-800 sm:flex-none">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="min-h-[48px] flex-1 rounded-full bg-indigo-600 px-6 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 sm:flex-none">
                {busy ? "Saving…" : existing ? "Save changes" : "Add application"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
