import { Link } from "react-router-dom";
import type { User } from "../api/client";

interface DashboardPageProps {
  user: User;
  completionPercent: number;
}

export function DashboardPage({ user, completionPercent }: DashboardPageProps) {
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
    </div>
  );
}
