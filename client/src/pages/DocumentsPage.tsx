import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ApiError, api, type DocumentDraft, type DocumentGuide, type User } from "../api/client";

const STATUS_TONE: Record<string, string> = {
  "Not started": "bg-slate-100 text-slate-700",
  "In progress": "bg-amber-100 text-amber-800",
  Ready: "bg-emerald-100 text-emerald-800",
};

const inputClass =
  "w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200";

function Drafter({ guide }: { guide: DocumentGuide }) {
  const [form, setForm] = useState({ action: "draft", user_input: "", target_university: "", target_program: "" });
  const [drafts, setDrafts] = useState<DocumentDraft[]>([]);
  const [active, setActive] = useState<DocumentDraft | null>(null);
  const [disclaimer, setDisclaimer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api.listDrafts(guide.doc_type).then((r) => setDrafts(r.data)).catch(() => undefined);
    setActive(null);
  }, [guide.doc_type]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api.createDraft({ doc_type: guide.doc_type, ...form });
      setActive(r.data);
      setDisclaimer(r.disclaimer);
      setDrafts([r.data, ...drafts].slice(0, 10));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  return (
    <section className="rounded-2xl border border-indigo-200 bg-white p-5 shadow-sm md:p-6" aria-labelledby="drafter-title">
      <h2 id="drafter-title" className="text-lg font-bold text-slate-900">Get help writing it</h2>
      <p className="mt-1 text-sm text-slate-600">
        Tell us real details: projects, results, why this programme. We'll shape them into a starting draft or outline. We never add
        achievements you didn't give us.
      </p>

      <form onSubmit={onSubmit} className="mt-4 space-y-3">
        <div className="flex gap-1 rounded-xl bg-slate-100 p-1 sm:inline-flex" role="radiogroup" aria-label="What do you need?">
          {[
            ["draft", "Start from my details"],
            ["improve", "Improve my existing draft"],
          ].map(([v, label]) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={form.action === v}
              onClick={() => setForm({ ...form, action: v })}
              className={`min-h-[44px] flex-1 rounded-lg px-3 text-sm font-semibold sm:flex-none ${form.action === v ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="d-uni" className="mb-1 block text-xs font-medium text-slate-600">Target university (optional)</label>
            <input id="d-uni" value={form.target_university} onChange={set("target_university")} maxLength={255} className={inputClass} />
          </div>
          <div>
            <label htmlFor="d-prog" className="mb-1 block text-xs font-medium text-slate-600">Target programme (optional)</label>
            <input id="d-prog" value={form.target_program} onChange={set("target_program")} maxLength={255} className={inputClass} />
          </div>
        </div>
        <div>
          <label htmlFor="d-input" className="mb-1 block text-xs font-medium text-slate-600">
            {form.action === "improve" ? "Paste your current draft" : "Your real details"}
          </label>
          <textarea
            id="d-input"
            value={form.user_input}
            onChange={set("user_input")}
            rows={6}
            minLength={40}
            maxLength={8000}
            required
            placeholder={
              form.action === "improve"
                ? "Paste your draft here."
                : "e.g. Final-year project: road-sign detection with YOLO, 91% accuracy. 3-month internship at a fintech building data dashboards. I want to specialise in computer vision for road safety."
            }
            className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
          />
          <p className="mt-1 text-xs text-slate-500">Your saved profile (degree, grades, English score) is added automatically.</p>
        </div>
        {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}
        <button type="submit" disabled={busy} className="min-h-[48px] w-full rounded-xl bg-indigo-600 px-6 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 sm:w-auto">
          {busy ? "Working on it…" : "Create draft"}
        </button>
      </form>

      {active && (
        <div className="mt-5 space-y-3" aria-live="polite">
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{disclaimer}</p>
          {active.source === "outline" && (
            <p className="text-xs text-slate-500">AI writing isn't switched on yet, so this is a structured outline built from your details.</p>
          )}
          <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-4 font-sans text-sm leading-relaxed text-slate-800">{active.content}</pre>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(active.content);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              } catch {
                setCopied(false);
              }
            }}
            className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:border-indigo-400"
          >
            {copied ? "Copied ✓" : "Copy text"}
          </button>
        </div>
      )}

      {drafts.length > 0 && (
        <div className="mt-5 border-t border-slate-100 pt-4">
          <h3 className="text-sm font-semibold text-slate-900">Your recent drafts</h3>
          <ul className="mt-2 space-y-1">
            {drafts.map((d) => (
              <li key={d.id}>
                <button type="button" onClick={() => setActive(d)} className="flex min-h-[44px] w-full items-center justify-between rounded-lg px-2 text-left text-sm hover:bg-slate-50">
                  <span className="truncate text-slate-800">{[d.target_program, d.target_university].filter(Boolean).join(" · ") || "General draft"}</span>
                  <span className="shrink-0 pl-2 text-xs text-slate-500">{new Date(d.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export function DocumentsPage({ user }: { user: User | null }) {
  const { docType } = useParams();
  const navigate = useNavigate();
  const [docs, setDocs] = useState<DocumentGuide[]>([]);
  const [statuses, setStatuses] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const notesTimer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    api
      .listDocuments()
      .then((r) => {
        setDocs(r.data);
        setStatuses(r.statuses);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [user]);

  const doc = docs.find((d) => d.doc_type === docType) ?? null;

  function patchLocal(type: string, progress: Partial<NonNullable<DocumentGuide["progress"]>>) {
    setDocs((all) => all.map((d) => (d.doc_type === type && d.progress ? { ...d, progress: { ...d.progress, ...progress } } : d)));
  }

  async function save(type: string, body: { status?: string; checklist_done?: number[]; notes?: string }) {
    try {
      await api.saveDocument(type, body);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function toggleItem(d: DocumentGuide, i: number) {
    if (!d.progress) return;
    const done = d.progress.checklist_done.includes(i) ? d.progress.checklist_done.filter((x) => x !== i) : [...d.progress.checklist_done, i];
    // Ticking the first item moves the document to "In progress"; everything ticked suggests "Ready".
    const status = d.progress.status === "Not started" && done.length > 0 ? "In progress" : d.progress.status;
    patchLocal(d.doc_type, { checklist_done: done, status });
    void save(d.doc_type, { checklist_done: done, status });
  }

  if (loading) return <p className="py-10 text-center text-slate-500" aria-live="polite">Loading documents…</p>;

  const writable = docs.filter((d) => d.ai_supported);
  const official = docs.filter((d) => !d.ai_supported);
  const readyCount = docs.filter((d) => d.progress?.status === "Ready").length;

  const card = (d: DocumentGuide) => (
    <li key={d.doc_type}>
      <Link
        to={`/documents/${d.doc_type}`}
        aria-current={d.doc_type === docType ? "page" : undefined}
        className={`flex min-h-[56px] items-center justify-between gap-2 rounded-xl border px-4 py-3 transition ${
          d.doc_type === docType ? "border-indigo-400 bg-indigo-50" : "border-slate-200 bg-white hover:border-indigo-300"
        }`}
      >
        <span className="text-sm font-semibold text-slate-900">{d.title}</span>
        {d.progress && (
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_TONE[d.progress.status] ?? STATUS_TONE["Not started"]}`}>
            {d.progress.status}
          </span>
        )}
      </Link>
    </li>
  );

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">Document Assistant</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900 md:text-3xl">Prepare your documents</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-600 md:text-base">
          What each document needs, what to avoid, and help writing the ones you write yourself.
          {user ? ` ${readyCount} of ${docs.length} ready.` : " Log in to track your progress."}
        </p>
      </header>

      {error && <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[320px_1fr]">
        <nav aria-label="Documents" className={`space-y-4 ${doc ? "hidden lg:block" : ""}`}>
          <div>
            <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">You write these</h2>
            <ul className="space-y-2">{writable.map(card)}</ul>
          </div>
          <div>
            <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Official documents</h2>
            <ul className="space-y-2">{official.map(card)}</ul>
          </div>
        </nav>

        {doc ? (
          <article className="min-w-0 space-y-5">
            <button type="button" onClick={() => navigate("/documents")} className="inline-flex min-h-[44px] items-center text-sm font-semibold text-indigo-700 hover:underline lg:hidden">
              ← All documents
            </button>
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{doc.ai_supported ? "You write this" : "Official document"}</p>
              <h2 className="mt-1 text-xl font-bold text-slate-900 md:text-2xl">{doc.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-700">{doc.summary}</p>

              {doc.progress && (
                <div className="mt-4">
                  <label htmlFor="doc-status" className="mb-1 block text-xs font-medium text-slate-600">Status</label>
                  <select
                    id="doc-status"
                    value={doc.progress.status}
                    onChange={(e) => {
                      patchLocal(doc.doc_type, { status: e.target.value });
                      void save(doc.doc_type, { status: e.target.value });
                    }}
                    className={`${inputClass} sm:w-60`}
                  >
                    {statuses.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </div>
              )}

              <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">What to include</h3>
                  <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-slate-700">
                    {doc.structure.map((s) => <li key={s}>{s}</li>)}
                  </ol>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Common mistakes</h3>
                  <ul className="mt-2 space-y-1.5 text-sm text-slate-700">
                    {doc.mistakes_to_avoid.map((m) => (
                      <li key={m} className="flex gap-2"><span className="text-red-500" aria-hidden="true">✕</span>{m}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-5">
                <h3 className="text-sm font-semibold text-slate-900">Checklist</h3>
                <ul className="mt-2 space-y-1">
                  {doc.checklist.map((c, i) => {
                    const done = doc.progress?.checklist_done.includes(i) ?? false;
                    return (
                      <li key={c}>
                        {doc.progress ? (
                          <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-lg px-2 py-2 hover:bg-slate-50">
                            <input type="checkbox" checked={done} onChange={() => toggleItem(doc, i)} className="mt-0.5 h-5 w-5 shrink-0 rounded border-slate-300 text-indigo-600" />
                            <span className={`text-sm ${done ? "text-slate-500 line-through" : "text-slate-800"}`}>{c}</span>
                          </label>
                        ) : (
                          <p className="flex gap-2 px-2 py-1 text-sm text-slate-700"><span aria-hidden="true">•</span>{c}</p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>

              {doc.progress && (
                <div className="mt-4">
                  <label htmlFor="doc-notes" className="mb-1 block text-xs font-medium text-slate-600">My notes (saved automatically)</label>
                  <textarea
                    id="doc-notes"
                    value={doc.progress.notes}
                    onChange={(e) => {
                      const notes = e.target.value;
                      patchLocal(doc.doc_type, { notes });
                      clearTimeout(notesTimer.current);
                      notesTimer.current = setTimeout(() => void save(doc.doc_type, { notes }), 800);
                    }}
                    rows={3}
                    maxLength={4000}
                    className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                  />
                </div>
              )}
            </section>

            {doc.ai_supported &&
              (user ? (
                <Drafter guide={doc} />
              ) : (
                <p className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-900">
                  <Link to="/login" className="font-semibold underline">Log in</Link> to get help writing your {doc.title}.
                </p>
              ))}
          </article>
        ) : (
          <div className="hidden rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-600 lg:block">
            Choose a document on the left to see what it needs.
          </div>
        )}
      </div>
    </div>
  );
}
