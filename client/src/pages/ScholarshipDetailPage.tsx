import { useEffect, useState } from "react";
import { FLAGS } from "../lib/countryMeta";
import { Flag } from "../components/ui/Flag";
import { Link, useParams } from "react-router-dom";
import { api, type Scholarship, type ScholarshipMatch, type User } from "../api/client";
import { DeadlineBadge, MatchPanel, formatDate } from "../components/ScholarshipBits";
import { VerificationBadge } from "../components/VerificationBadge";

function Row({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="rounded-xl bg-slate-50 p-3">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium text-slate-800">{value}</dd>
    </div>
  );
}

export function ScholarshipDetailPage({ user }: { user: User | null }) {
  const { id = "" } = useParams();
  const [s, setS] = useState<Scholarship | null>(null);
  const [match, setMatch] = useState<ScholarshipMatch | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    api
      .getScholarship(id)
      .then((r) => {
        if (cancelled) return;
        setS(r.data);
        setMatch(r.match);
        setSaved(r.saved);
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
  }, [id, user]);

  async function toggleSave() {
    if (!s) return;
    setSaving(true);
    try {
      const r = saved ? await api.unsaveScholarship(s.id) : await api.saveScholarship(s.id);
      setSaved(r.saved);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const back = (
    <Link to="/scholarships" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-indigo-700 hover:underline">
      ← All scholarships
    </Link>
  );

  if (status === "loading") return <p className="py-10 text-center text-slate-500" aria-live="polite">Loading scholarship…</p>;
  if (status !== "ready" || !s) {
    return (
      <div className="space-y-4">
        {back}
        <div className={`rounded-xl border p-6 text-center ${status === "missing" ? "border-slate-200 bg-white" : "border-red-200 bg-red-50 text-red-700"}`} role={status === "error" ? "alert" : undefined}>
          {status === "missing" ? "We couldn't find that scholarship." : `Couldn't load this scholarship: ${error}`}
        </div>
      </div>
    );
  }

  const closed = s.timeline_status === "Closed";
  const e = s.eligibility;

  return (
    <article className="space-y-5">
      {back}

      <header className="rounded-xl border border-slate-200 bg-white p-5 md:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <DeadlineBadge s={s} />
          <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">{s.scholarship_category}</span>
        </div>
        <h1 className="mt-3 text-2xl font-bold leading-tight text-slate-900 md:text-3xl">{s.name}</h1>
        <p className="mt-2 text-slate-600">
          {s.funding_organization} · <Flag emoji={FLAGS[s.country] ?? "🌍"} className="mx-0.5" /> {s.country}
          {s.university_name ? ` · ${s.university_name}` : ""} · {s.degree_level}
        </p>
        <p className="mt-1 text-sm text-slate-500">
          Application window: {formatDate(s.opening_date)} to {formatDate(s.closing_date)}
        </p>

        {closed && (
          <p className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700" role="status">
            This round has closed. Check the official page for the next round's dates.
          </p>
        )}

        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <a
            href={s.official_application_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-indigo-600 px-6 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Official scholarship page ↗
          </a>
          {user ? (
            <button
              type="button"
              onClick={toggleSave}
              disabled={saving}
              aria-pressed={saved}
              className={`inline-flex min-h-[48px] items-center justify-center rounded-xl border px-6 text-sm font-semibold disabled:opacity-60 ${
                saved ? "border-indigo-600 bg-indigo-50 text-indigo-700" : "border-slate-300 bg-white text-slate-800 hover:border-indigo-400"
              }`}
            >
              {saved ? "★ Saved" : "☆ Save for later"}
            </button>
          ) : (
            <Link to="/login" className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-slate-300 px-6 text-sm font-semibold text-slate-800">
              Log in to save and check eligibility
            </Link>
          )}
        </div>

        <div className="mt-5">
          <VerificationBadge status={s.verification_status} needsReview={s.needs_review} lastVerifiedAt={s.last_verified_at} sourceUrl={s.official_application_url} />
        </div>
      </header>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {match && <MatchPanel match={match} />}

          <section className="rounded-xl border border-slate-200 bg-white p-5 md:p-6">
            <h2 className="text-lg font-bold text-slate-900">What it covers</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">{s.financial_coverage_summary}</p>
            <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Row label="Monthly stipend" value={s.monthly_stipend} />
              <Row label="Tuition" value={s.tuition_fee_coverage} />
              <Row label="Accommodation" value={s.accommodation_support} />
              <Row label="Travel" value={s.travel_allowance} />
            </dl>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 md:p-6">
            <h2 className="text-lg font-bold text-slate-900">How to apply</h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700">{s.application_procedure}</p>
          </section>
        </div>

        <aside className="space-y-5">
          {s.required_documents.length > 0 && (
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-lg font-bold text-slate-900">Documents</h2>
              <ul className="mt-3 space-y-2">
                {s.required_documents.map((doc) => (
                  <li key={doc} className="flex gap-2 text-sm text-slate-700">
                    <span className="text-indigo-600" aria-hidden="true">•</span>
                    {doc}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {e && (
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-lg font-bold text-slate-900">Eligibility</h2>
              <dl className="mt-3 space-y-3 text-sm">
                {e.eligible_nationalities.length > 0 && (
                  <div><dt className="text-xs text-slate-500">Nationalities</dt><dd className="text-slate-800">{e.eligible_nationalities.join(", ")}</dd></div>
                )}
                {(e.min_cgpa != null || e.cgpa_note) && (
                  <div><dt className="text-xs text-slate-500">Grades</dt><dd className="text-slate-800">{e.cgpa_note ?? `Minimum ${e.min_cgpa} out of 4.0`}</dd></div>
                )}
                {e.english_requirement_type && (
                  <div><dt className="text-xs text-slate-500">English</dt><dd className="text-slate-800">{e.english_requirement_type}</dd></div>
                )}
                {e.eligible_fields.length > 0 && (
                  <div><dt className="text-xs text-slate-500">Fields</dt><dd className="text-slate-800">{e.eligible_fields.join(", ")}</dd></div>
                )}
                {e.requires_professor_acceptance && (
                  <div><dt className="text-xs text-slate-500">Supervisor</dt><dd className="text-slate-800">Acceptance letter may be needed</dd></div>
                )}
                {e.additional_notes && (
                  <div><dt className="text-xs text-slate-500">Also note</dt><dd className="text-slate-800">{e.additional_notes}</dd></div>
                )}
              </dl>
            </section>
          )}
        </aside>
      </div>
    </article>
  );
}
