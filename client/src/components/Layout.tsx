import type { ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api, type User } from "../api/client";

interface LayoutProps {
  user: User | null;
  onLogout: () => void;
  children: ReactNode;
}

export function Layout({ user, onLogout, children }: LayoutProps) {
  const location = useLocation();
  const navigate = useNavigate();

  async function handleLogout() {
    await api.logout();
    onLogout();
    navigate("/login");
  }

  const isActive = (path: string) => location.pathname === path;

  return (
    <div className="min-h-screen flex flex-col pb-16 md:pb-0">
      {/* Top Bar (always visible for brand; nav links on md+) */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link to={user ? "/dashboard" : "/login"} className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-lg">
              B
            </div>
            <span className="font-bold text-slate-900 text-lg tracking-tight">Beyond Borders</span>
          </Link>

          <nav className="hidden md:flex items-center gap-4">
            {user ? (
              <>
                <Link
                  to="/dashboard"
                  className={`px-3 py-2 rounded-lg text-sm font-medium ${
                    isActive("/dashboard")
                      ? "bg-indigo-50 text-indigo-700"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Dashboard
                </Link>
                <Link
                  to="/profile"
                  className={`px-3 py-2 rounded-lg text-sm font-medium ${
                    isActive("/profile")
                      ? "bg-indigo-50 text-indigo-700"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Profile
                </Link>
                <span className="text-sm text-slate-500 pl-2 border-l border-slate-200">
                  {user.full_name}
                </span>
                <button
                  onClick={handleLogout}
                  className="px-3 py-2 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className={`px-3 py-2 rounded-lg text-sm font-medium ${
                    isActive("/login") ? "bg-indigo-50 text-indigo-700" : "text-slate-600"
                  }`}
                >
                  Log In
                </Link>
                <Link
                  to="/register"
                  className="px-4 py-2 rounded-lg text-sm font-medium bg-indigo-600 text-white hover:bg-indigo-700"
                >
                  Sign Up
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-6 md:py-10">{children}</main>

      {/* Mobile Bottom Navigation (< 768px) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 z-30 flex justify-around items-center h-16">
        {user ? (
          <>
            <Link
              to="/dashboard"
              className={`flex flex-col items-center justify-center w-full h-full text-xs font-medium ${
                isActive("/dashboard") ? "text-indigo-600" : "text-slate-500"
              }`}
            >
              <span>Dashboard</span>
            </Link>
            <Link
              to="/profile"
              className={`flex flex-col items-center justify-center w-full h-full text-xs font-medium ${
                isActive("/profile") ? "text-indigo-600" : "text-slate-500"
              }`}
            >
              <span>Profile</span>
            </Link>
            <button
              onClick={handleLogout}
              className="flex flex-col items-center justify-center w-full h-full text-xs font-medium text-red-600"
            >
              <span>Logout</span>
            </button>
          </>
        ) : (
          <>
            <Link
              to="/login"
              className={`flex flex-col items-center justify-center w-full h-full text-xs font-medium ${
                isActive("/login") ? "text-indigo-600" : "text-slate-500"
              }`}
            >
              <span>Log In</span>
            </Link>
            <Link
              to="/register"
              className={`flex flex-col items-center justify-center w-full h-full text-xs font-medium ${
                isActive("/register") ? "text-indigo-600" : "text-slate-500"
              }`}
            >
              <span>Sign Up</span>
            </Link>
          </>
        )}
      </nav>
    </div>
  );
}
