import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError, api, type CommunityFilters } from "../api/client";

const inputClass =
  "w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200";

export function NewPostPage() {
  const navigate = useNavigate();
  const [filters, setFilters] = useState<CommunityFilters | null>(null);
  const [form, setForm] = useState({ title: "", body: "", category: "", country: "", university_id: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string[]>>({});
  const [held, setHeld] = useState<{ id: number; message: string } | null>(null);

  useEffect(() => {
    api.getCommunityFilters().then(setFilters).catch((e: Error) => setError(e.message));
  }, []);

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });
  const unis = filters?.universities.filter((u) => !form.country || u.country === form.country) ?? [];

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setFields({});
    try {
      const r = await api.createPost({
        title: form.title,
        body: form.body,
        category: form.category,
        country: form.country || null,
        university_id: form.university_id ? Number(form.university_id) : null,
      });
      if (r.held) setHeld({ id: r.id, message: r.message });
      else navigate(`/community/${r.id}`);
    } catch (err) {
      setError((err as Error).message);
      if (err instanceof ApiError) setFields(err.fields);
    } finally {
      setBusy(false);
    }
  }

  if (held) {
    return (
      <div className="mx-auto max-w-xl space-y-4 rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-900">
        <h1 className="text-xl font-bold">Sent for review</h1>
        <p className="text-sm">{held.message}</p>
        <div className="flex gap-3">
          <Link to={`/community/${held.id}`} className="inline-flex min-h-[44px] items-center rounded-xl bg-amber-900 px-4 text-sm font-semibold text-white">View my post</Link>
          <Link to="/community" className="inline-flex min-h-[44px] items-center text-sm font-semibold underline">Back to the community</Link>
        </div>
      </div>
    );
  }

  const fieldError = (k: string) => (fields[k]?.[0] ? <p className="mt-1 text-xs text-red-600">{fields[k][0]}</p> : null);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link to="/community" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-indigo-700 hover:underline">← Back</Link>
      <h1 className="text-2xl font-bold text-slate-900">Start a discussion</h1>
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
        <p className="font-semibold text-slate-900">Before you post</p>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          <li>Other students see your first name and last initial only.</li>
          <li>Don't share phone numbers, emails or passport details. Posts with links or contact details wait for a moderator.</li>
          <li>Promises of guaranteed admission or visas, and requests for upfront fees, aren't allowed.</li>
        </ul>
      </div>

      <form onSubmit={onSubmit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}
        <div>
          <label htmlFor="p-title" className="mb-1 block text-xs font-medium text-slate-600">Title</label>
          <input id="p-title" value={form.title} onChange={set("title")} minLength={8} maxLength={200} required placeholder="e.g. How long did your APS certificate take?" className={inputClass} />
          {fieldError("title")}
        </div>
        <div>
          <label htmlFor="p-cat" className="mb-1 block text-xs font-medium text-slate-600">Topic</label>
          <select id="p-cat" value={form.category} onChange={set("category")} required className={inputClass}>
            <option value="" disabled>Choose a topic</option>
            {filters?.categories.map((c) => <option key={c}>{c}</option>)}
          </select>
          {fieldError("category")}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="p-country" className="mb-1 block text-xs font-medium text-slate-600">Country (optional)</label>
            <select id="p-country" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value, university_id: "" })} className={inputClass}>
              <option value="">Any country</option>
              {filters?.countries.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="p-uni" className="mb-1 block text-xs font-medium text-slate-600">University (optional)</label>
            <select id="p-uni" value={form.university_id} onChange={set("university_id")} className={inputClass}>
              <option value="">Any university</option>
              {unis.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
            {fieldError("university_id")}
          </div>
        </div>
        <div>
          <label htmlFor="p-body" className="mb-1 block text-xs font-medium text-slate-600">Your post</label>
          <textarea id="p-body" value={form.body} onChange={set("body")} rows={8} minLength={20} maxLength={5000} required className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200" />
          <p className="mt-1 text-right text-xs text-slate-400">{form.body.length}/5000</p>
          {fieldError("body")}
        </div>
        <button type="submit" disabled={busy} className="min-h-[48px] w-full rounded-xl bg-indigo-600 px-6 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 sm:w-auto">
          {busy ? "Posting…" : "Post"}
        </button>
      </form>
    </div>
  );
}
