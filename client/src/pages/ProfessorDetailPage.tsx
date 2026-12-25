import { useEffect, useState, type FormEvent } from "react";
import { FLAGS } from "../lib/countryMeta";
import { Flag } from "../components/ui/Flag";
import { Link, useParams } from "react-router-dom";
import { api, type EmailDraft, type Professor, type User } from "../api/client";
import { VerificationBadge } from "../components/VerificationBadge";

const inputClass =
  "w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-4 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200";

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          setCopied(false);
        }
      }}
      className="min-h-[44px] rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:border-indigo-400"
    >
      {copied ? "Copied ✓" : label}
    </button>
  );
}

function EmailDrafter({ prof, user }: { prof: Professor; user: User | null }) {
  const [form, setForm] = useState({ purpose: "PhD student", intake: "", paper_title: "", background: "" });
  const [draft, setDraft] = useState<EmailDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      setDraft(await api.draftProfessorEmail(prof.id, form));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 md:p-6" aria-labelledby="draft-title">
      <h2 id="draft-title" className="text-lg font-bold text-slate-900">Draft a first email</h2>
      <p className="mt-1 text-sm text-slate-600">
        We'll build a starting draft{user ? " from your profile" : ""}. Parts in [square brackets] are for you to write honestly.
        {!user && (
          <> <Link to="/login" className="font-semibold text-indigo-700 underline">Log in</Link> to fill in your name and degree automatically.</>
        )}
      </p>

      <form onSubmit={onSubmit} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="d-purpose" className="mb-1 block text-xs font-medium text-slate-600">You are asking about</label>
          <select id="d-purpose" value={form.purpose} onChange={set("purpose")} className={inputClass}>
            <option>PhD student</option>
            <option>Master's thesis student</option>
            <option>research-based Master's student</option>
            <option>research intern</option>
          </select>
        </div>
        <div>
          <label htmlFor="d-intake" className="mb-1 block text-xs font-medium text-slate-600">Intake</label>
          <input id="d-intake" value={form.intake} onChange={set("intake")} maxLength={40} placeholder="e.g. Fall 2027" className={inputClass} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="d-paper" className="mb-1 block text-xs font-medium text-slate-600">A paper of theirs you've read (optional)</label>
          <select id="d-paper" value={form.paper_title} onChange={set("paper_title")} className={inputClass}>
            <option value="">None yet</option>
            {prof.publications?.map((p) => <option key={p.id} value={p.title}>{p.title} ({p.year})</option>)}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="d-bg" className="mb-1 block text-xs font-medium text-slate-600">Your most relevant project or experience (optional)</label>
          <textarea
            id="d-bg"
            value={form.background}
            onChange={set("background")}
            maxLength={1200}
            rows={3}
            placeholder="e.g. Final-year project: built a model that segments road images, 85% accuracy."
            className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
          />
        </div>
        <div className="sm:col-span-2">
          <button type="submit" disabled={busy} className="min-h-[48px] w-full rounded-full bg-indigo-600 px-6 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 sm:w-auto">
            {busy ? "Building draft…" : draft ? "Rebuild draft" : "Build my draft"}
          </button>
        </div>
      </form>

      {error && <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}

      {draft && (
        <div className="mt-5 space-y-3" aria-live="polite">
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{draft.disclaimer}</p>
          {draft.is_demo && (
            <p className="rounded-xl border border-fuchsia-200 bg-fuchsia-50 p-3 text-sm text-fuchsia-900">
              This is a fictional demo professor. Don't send this email.
            </p>
          )}
          <div>
            <p className="text-xs font-medium text-slate-500">Subject</p>
            <p className="mt-1 rounded-xl bg-slate-50 p-3 text-sm font-medium text-slate-900">{draft.subject}</p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Email</p>
            <pre className="mt-1 whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-4 font-sans text-sm leading-relaxed text-slate-800">{draft.body}</pre>
          </div>
          <div className="flex flex-wrap gap-2">
            <CopyButton text={draft.subject} label="Copy subject" />
            <CopyButton text={draft.body} label="Copy email" />
            {draft.to && !draft.is_demo && (
              <a
                href={`mailto:${draft.to}?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body)}`}
                className="inline-flex min-h-[44px] items-center rounded-full bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Open in my email app
              </a>
            )}
          </div>
          <div className="rounded-xl bg-indigo-50 p-4">
            <p className="text-sm font-semibold text-indigo-900">Before you send</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-indigo-900">
              {draft.tips.map((t) => <li key={t}>{t}</li>)}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}

export function ProfessorDetailPage({ user }: { user: User | null }) {
  const { id = "" } = useParams();
  const [prof, setProf] = useState<Professor | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    api
      .getProfessor(id)
      .then((r) => {
        if (cancelled) return;
        setProf(r.data);
        setStatus("ready");
        document.title = `${r.data.name} | Beyond Borders`;
      })
      .catch((e: Error) => {
        if (cancelled) return;
        if (e.message.toLowerCase().includes("not found")) setStatus("missing");
        else {
          setError(e.message);
          setStatus("error");
        }
      });
    return () => {
      cancelled = true;
      document.title = "Beyond Borders";
    };
  }, [id]);

  const back = (
    <Link to="/professors" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-indigo-700 hover:underline">
      ← All professors
    </Link>
  );

  if (status === "loading") return <p className="py-10 text-center text-slate-500" aria-live="polite">Loading profile…</p>;
  if (status !== "ready" || !prof) {
    return (
      <div className="space-y-4">
        {back}
        <div className={`rounded-xl border p-6 text-center ${status === "missing" ? "border-slate-200 bg-white" : "border-red-200 bg-red-50 text-red-700"}`} role={status === "error" ? "alert" : undefined}>
          {status === "missing" ? "We couldn't find that professor." : `Couldn't load this profile: ${error}`}
        </div>
      </div>
    );
  }

  return (
    <article className="space-y-5">
      {back}

      <header className="rounded-xl border border-slate-200 bg-white p-5 md:p-8">
        {prof.is_demo && (
          <p className="mb-4 rounded-xl border border-fuchsia-200 bg-fuchsia-50 p-3 text-sm text-fuchsia-900" role="note">
            <strong>Demo profile:</strong> this person is fictional and exists only for testing.
          </p>
        )}
        <h1 className=" text-2xl font-bold leading-tight text-slate-900 md:text-3xl">{prof.name}</h1>
        <p className="mt-1 text-slate-600">{prof.designation} · {prof.department}</p>
        {prof.university && (
          <Link to={`/universities/${prof.university.id}`} className="mt-1 inline-flex min-h-[44px] items-center text-sm font-semibold text-indigo-700 hover:underline">
            <Flag emoji={FLAGS[prof.university.country]} className="mr-2" />
            {prof.university.name}, {prof.university.country}
          </Link>
        )}

        <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-slate-50 p-3">
            <dt className="text-xs text-slate-500">Supervision</dt>
            <dd className="mt-0.5 text-sm font-medium text-slate-800">{prof.supervision_status}</dd>
          </div>
          {prof.lab_name && (
            <div className="rounded-xl bg-slate-50 p-3">
              <dt className="text-xs text-slate-500">Lab</dt>
              <dd className="mt-0.5 text-sm font-medium text-slate-800">
                {prof.lab_website ? (
                  <a href={prof.lab_website} target="_blank" rel="noopener noreferrer" className="text-indigo-700 underline">{prof.lab_name} ↗</a>
                ) : prof.lab_name}
              </dd>
            </div>
          )}
        </dl>
        <p className="mt-2 text-xs text-slate-500">
          Whether a professor is taking students changes often. Check their faculty or lab page before writing.
        </p>

        <div className="mt-4">
          <VerificationBadge
            status={prof.verification_status}
            needsReview={prof.needs_review}
            lastVerifiedAt={prof.last_verified_at}
            sourceUrl={prof.faculty_profile_url}
            unverifiedText="This profile hasn't been checked against the professor's official faculty page yet. Confirm their details and whether they're taking students before you write."
          />
        </div>
      </header>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <EmailDrafter prof={prof} user={user} />
        </div>
        <aside className="space-y-5">
          {prof.bio && (
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-lg font-bold text-slate-900">About</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-700">{prof.bio}</p>
            </section>
          )}
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-bold text-slate-900">Research areas</h2>
            <ul className="mt-3 space-y-2">
              {prof.research_areas.map((a) => (
                <li key={a.id} className="text-sm">
                  <span className="font-medium text-slate-900">{a.field_name}</span>
                  {a.keywords && <span className="text-slate-500">: {a.keywords}</span>}
                </li>
              ))}
            </ul>
          </section>
          {prof.publications && prof.publications.length > 0 && (
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-lg font-bold text-slate-900">Recent publications</h2>
              <ul className="mt-3 space-y-3">
                {prof.publications.map((p) => (
                  <li key={p.id} className="text-sm">
                    {p.link ? (
                      <a href={p.link} target="_blank" rel="noopener noreferrer" className="font-medium text-indigo-700 underline">{p.title} ↗</a>
                    ) : (
                      <span className="font-medium text-slate-900">{p.title}</span>
                    )}
                    <p className="text-xs text-slate-500">{[p.venue, p.year].filter(Boolean).join(" · ")}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </article>
  );
}
