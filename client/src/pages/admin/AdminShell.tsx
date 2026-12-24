import type { ReactNode } from "react";
import { Link, NavLink } from "react-router-dom";
import type { Role } from "../../api/client";

const TABS: { to: string; label: string; minRole: Role }[] = [
  { to: "/admin", label: "Overview", minRole: "moderator" },
  { to: "/admin/content", label: "Content", minRole: "admin" },
  { to: "/admin/scholarship-updates", label: "Scholarship updates", minRole: "admin" },
  { to: "/admin/assistant", label: "AI assistant", minRole: "admin" },
  { to: "/admin/users", label: "Users & roles", minRole: "admin" },
  { to: "/community/moderation", label: "Moderation", minRole: "moderator" },
  { to: "/admin/audit", label: "Audit log", minRole: "admin" },
];

export function canSee(role: Role | undefined, min: Role) {
  const rank = { student: 0, moderator: 1, admin: 2 } as const;
  return rank[role ?? "student"] >= rank[min];
}

export function AdminShell({ role, title, subtitle, actions, children }: {
  role: Role | undefined;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[1.75rem] font-bold leading-tight text-slate-900 md:text-[2.25rem]">{title}</h1>
            <p className="mt-1 text-sm text-slate-600">{subtitle ? `${subtitle} ` : ""}<span className="text-slate-400">Signed in as {role}.</span></p>
          </div>
          {actions}
        </div>
      </div>
      <nav aria-label="Admin sections" className="-mx-4 overflow-x-auto px-4">
        <ul className="flex gap-2 border-b border-slate-200 pb-px">
          {TABS.filter((t) => canSee(role, t.minRole)).map((t) => (
            <li key={t.to}>
              <NavLink
                to={t.to}
                end={t.to === "/admin"}
                className={({ isActive }) =>
                  `inline-flex min-h-[44px] items-center whitespace-nowrap border-b-2 px-3 text-sm font-medium ${
                    isActive ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-600 hover:text-slate-900"
                  }`
                }
              >
                {t.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      {children}
    </div>
  );
}

export function NoAccess() {
  return (
    <div className="mx-auto max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center">
      <h1 className="text-xl font-bold text-slate-900">Staff only</h1>
      <p className="mt-2 text-sm text-slate-600">This area is for the Beyond Borders team. If you need access, ask an admin to give your account a role.</p>
      <Link to="/dashboard" className="mt-5 inline-flex min-h-[44px] items-center rounded-full bg-indigo-600 px-5 text-sm font-semibold text-white">Back to dashboard</Link>
    </div>
  );
}

export function ErrorBox({ message }: { message: string }) {
  return <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{message}</p>;
}

export function Pager({ page, total, pageSize, onPage }: { page: number; total: number; pageSize: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-3 text-sm text-slate-600">
      <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 font-medium disabled:opacity-40">Previous</button>
      <span>Page {page} of {pages} · {total} total</span>
      <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)} className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 font-medium disabled:opacity-40">Next</button>
    </div>
  );
}

export function humanize(name: string) {
  const s = name.replace(/_id$/, "").replace(/_usd$/, " (USD)").replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function timeAgo(iso: string | null) {
  if (!iso) return "never";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export const ACTION_LABELS: Record<string, string> = {
  "auth.register": "Signed up",
  "auth.login": "Logged in",
  "auth.login_failed": "Failed login",
  "auth.login_blocked": "Suspended user tried to log in",
  "auth.logout": "Logged out",
  "admin.role_changed": "Changed a role",
  "admin.user_suspended": "Suspended a user",
  "admin.user_restored": "Restored a user",
  "admin.bootstrap_admin": "Became first admin",
  "content.created": "Created content",
  "content.updated": "Edited content",
  "content.deleted": "Deleted content",
  "content.verified": "Verified content",
  "community.post_moderated": "Moderated a post",
  "community.reply_moderated": "Moderated a reply",
};
