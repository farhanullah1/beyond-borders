import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, type Scholarship, type User } from "../api/client";
import { DeadlineBadge } from "../components/ScholarshipBits";

interface DashboardPageProps {
  user: User;
  completionPercent: number;
}

export function DashboardPage({ user, completionPercent }: DashboardPageProps) {
  const [saved, setSaved] = useState<Scholarship[] | null>(null);

  useEffect(() => {
    api.getSavedScholarships().then((r) => setSaved(r.data)).catch(() => setSaved([]));
  }, []);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 md:p-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600 mb-1">
          Student Dashboard
        </p>
        <h1 className="text-2xl md:text-3xl font-bold text-slate-900">
          Welcome, {user.full_name}
        </h1>
        <p className="text-sm text-slate-500 mt-1">{user.email}</p>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 md:p-8">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Profile Completion</h2>
            <p className="text-sm text-slate-500">
              Complete all 10 academic & preference fields to unlock personalized guidance.
            </p>
          </div>
          <span className="text-3xl font-extrabold text-indigo-600">{completionPercent}%</span>
        </div>

        <div className="w-full h-3.5 bg-slate-100 rounded-full overflow-hidden mb-6">
          <div
            className="h-full bg-indigo-600 rounded-full transition-all duration-300"
            style={{ width: `${completionPercent}%` }}
          />
        </div>

        <Link
          to="/profile"
          className="inline-flex items-center justify-center min-h-[48px] px-6 py-3 rounded-xl bg-indigo-600 text-white font-semibold text-sm hover:bg-indigo-700"
        >
          {completionPercent === 100 ? "View / Edit Profile" : "Complete Your Profile"}
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Link to="/tracker" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-indigo-300 hover:shadow-md">
          <h2 className="text-lg font-bold text-slate-900">My applications →</h2>
          <p className="mt-1 text-sm text-slate-600">Deadlines, documents and progress for every university you apply to.</p>
        </Link>
        <Link to="/documents" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-indigo-300 hover:shadow-md">
          <h2 className="text-lg font-bold text-slate-900">Documents →</h2>
          <p className="mt-1 text-sm text-slate-600">Checklists for transcripts and passports, and help writing your SOP and CV.</p>
        </Link>
        <Link to="/guides" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-indigo-300 hover:shadow-md">
          <h2 className="text-lg font-bold text-slate-900">Application guide →</h2>
          <p className="mt-1 text-sm text-slate-600">Fourteen steps from choosing a country to arriving, with checklists.</p>
        </Link>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 md:p-8">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">Saved scholarships</h2>
          <Link to="/scholarships?view=matches" className="text-sm font-semibold text-indigo-700 hover:underline">
            My matches →
          </Link>
        </div>
        {saved === null ? (
          <p className="mt-3 text-sm text-slate-500">Loading…</p>
        ) : saved.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            Nothing saved yet. <Link to="/scholarships" className="font-semibold text-indigo-700 underline">Browse scholarships</Link> and tap "Save for later".
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100">
            {saved.map((s) => (
              <li key={s.id}>
                <Link to={`/scholarships/${s.id}`} className="flex min-h-[56px] flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <span className="font-medium text-slate-900">{s.name}</span>
                  <DeadlineBadge s={s} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
