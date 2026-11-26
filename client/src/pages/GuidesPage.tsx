import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, type GuideSummary, type User } from "../api/client";
import { VerificationBadge } from "../components/VerificationBadge";

export function ProgressBar({ percent, label }: { percent: number; label: string }) {
  return (
    <div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <div className="h-full rounded-full bg-indigo-600 transition-all duration-300" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

export function GuidesPage({ user }: { user: User | null }) {
  const [guides, setGuides] = useState<GuideSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .listGuides()
      .then((r) => setGuides(r.data))
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [user]);

  const general = guides.find((g) => !g.country);
  const byCountry = guides.filter((g) => g.country);

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">Application Guide</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900 md:text-3xl">Your application, step by step</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-600 md:text-base">
          Fourteen steps from choosing a country to arriving, with the documents you'll need at each stage.
          {user ? " Tick steps off as you go and we'll remember where you are." : " Log in to track your progress."}
        </p>
      </header>

      {loading && <p className="text-sm text-slate-500" aria-live="polite">Loading guides…</p>}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">
          Couldn't load guides: {error}
        </div>
      )}

      {general && (
        <Link
          to={`/guides/${general.slug}`}
          className="block rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-600 to-indigo-700 p-6 text-white shadow-sm transition hover:shadow-md focus:outline-none focus:ring-2 focus:ring-indigo-300 md:p-8"
        >
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-200">Start here</p>
          <h2 className="mt-1 text-xl font-bold md:text-2xl">{general.title}</h2>
          {general.summary && <p className="mt-2 max-w-2xl text-sm text-indigo-100">{general.summary}</p>}
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-indigo-100">
            <span>{general.step_count} steps</span>
            {general.estimated_timeline && <span>{general.estimated_timeline}</span>}
          </div>
          {general.progress && (
            <div className="mt-4 max-w-md">
              <div className="h-2.5 overflow-hidden rounded-full bg-indigo-400/40">
                <div className="h-full rounded-full bg-white" style={{ width: `${general.progress.percent}%` }} />
              </div>
              <p className="mt-1 text-xs text-indigo-100">
                {general.progress.completed} of {general.progress.total} steps done
              </p>
            </div>
          )}
        </Link>
      )}

      {byCountry.length > 0 && (
        <section aria-labelledby="by-country">
          <h2 id="by-country" className="mb-3 text-lg font-bold text-slate-900">Guides for each country</h2>
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {byCountry.map((g) => (
              <li key={g.id}>
                <Link
                  to={`/guides/${g.slug}`}
                  className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-indigo-300"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold leading-snug text-slate-900">
                      <span className="mr-1.5" aria-hidden="true">{g.country?.flag_emoji}</span>
                      {g.title}
                    </h3>
                    <VerificationBadge compact status={g.verification_status} needsReview={g.needs_review} lastVerifiedAt={g.last_verified_at} />
                  </div>
                  {g.estimated_timeline && <p className="mt-2 text-sm text-slate-600">{g.estimated_timeline}</p>}
                  <div className="mt-auto pt-4">
                    {g.progress ? (
                      <>
                        <ProgressBar percent={g.progress.percent} label={`${g.title} progress`} />
                        <p className="mt-1 text-xs text-slate-500">
                          {g.progress.completed} of {g.progress.total} steps done
                        </p>
                      </>
                    ) : (
                      <p className="text-sm font-semibold text-indigo-700">{g.step_count} steps →</p>
                    )}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
