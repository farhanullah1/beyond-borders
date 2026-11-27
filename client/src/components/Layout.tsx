import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api, type User } from "../api/client";

interface LayoutProps {
  user: User | null;
  onLogout: () => void;
  children: ReactNode;
}

// Discovery pages, grouped under "Explore" in the laptop menu.
const EXPLORE_LINKS = [
  { path: "/countries", label: "Countries", hint: "Costs, work rights and intakes" },
  { path: "/universities", label: "Universities", hint: "Browse and visit official sites" },
  { path: "/scholarships", label: "Scholarships", hint: "Funding with eligibility checks" },
  { path: "/professors", label: "Professors", hint: "Find a supervisor, draft an email" },
];

// Pages listed in the phone "More" menu. Add each new module here.
const MORE_LINKS = [
  { path: "/countries", label: "Countries" },
  { path: "/universities", label: "Universities" },
  { path: "/scholarships", label: "Scholarships" },
  { path: "/professors", label: "Professors" },
  { path: "/guides", label: "Application guide" },
  { path: "/documents", label: "Documents" },
  { path: "/visa", label: "Visa & departure" },
  { path: "/community", label: "Community" },
  { path: "/assistant", label: "AI assistant" },
  { path: "/tracker", label: "My applications" },
];

export function Layout({ user, onLogout, children }: LayoutProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [exploreOpen, setExploreOpen] = useState(false);
  const exploreRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const navigate = useNavigate();

  // Close menus whenever the page changes.
  useEffect(() => {
    setMoreOpen(false);
    setExploreOpen(false);
  }, [location.pathname]);

  // Close the Explore menu on outside click or Escape.
  useEffect(() => {
    if (!exploreOpen) return;
    const onClick = (e: MouseEvent) => {
      if (exploreRef.current && !exploreRef.current.contains(e.target as Node)) setExploreOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setExploreOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [exploreOpen]);

  async function handleLogout() {
    await api.logout();
    onLogout();
    navigate("/login");
  }

  const isActive = (path: string) =>
    location.pathname === path || location.pathname.startsWith(`${path}/`);

  const desktopLink = (path: string, label: string) => (
    <Link
      to={path}
      aria-current={isActive(path) ? "page" : undefined}
      className={`px-2.5 py-2 rounded-lg text-sm font-medium ${
        isActive(path) ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:text-slate-900"
      }`}
    >
      {label}
    </Link>
  );

  const mobileLink = (path: string, label: string) => (
    <Link
      to={path}
      aria-current={isActive(path) ? "page" : undefined}
      className={`flex flex-col items-center justify-center w-full h-full text-xs font-medium ${
        isActive(path) ? "text-indigo-600" : "text-slate-500"
      }`}
    >
      <span>{label}</span>
    </Link>
  );

  return (
    <div className="min-h-screen flex flex-col pb-16 lg:pb-0">
      {/* Top Bar (always visible for brand; nav links on md+) */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link to={user ? "/dashboard" : "/login"} className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-lg">
              B
            </div>
            <span className="whitespace-nowrap font-bold text-slate-900 text-lg tracking-tight">Beyond Borders</span>
          </Link>

          <nav className="hidden lg:flex items-center gap-1 xl:gap-2">
            <div className="relative" ref={exploreRef}>
              <button
                type="button"
                onClick={() => setExploreOpen((o) => !o)}
                aria-expanded={exploreOpen}
                aria-haspopup="true"
                className={`px-2.5 py-2 rounded-lg text-sm font-medium ${
                  EXPLORE_LINKS.some((l) => isActive(l.path)) ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Explore ▾
              </button>
              {exploreOpen && (
                <div className="absolute left-0 top-full z-40 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-2 shadow-lg">
                  {EXPLORE_LINKS.map((l) => (
                    <Link
                      key={l.path}
                      to={l.path}
                      aria-current={isActive(l.path) ? "page" : undefined}
                      className={`block rounded-xl px-3 py-2.5 ${isActive(l.path) ? "bg-indigo-50" : "hover:bg-slate-50"}`}
                    >
                      <span className="block text-sm font-semibold text-slate-900">{l.label}</span>
                      <span className="block text-xs text-slate-500">{l.hint}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
            {desktopLink("/guides", "Guide")}
            {desktopLink("/documents", "Documents")}
            {desktopLink("/visa", "Visa")}
            {desktopLink("/community", "Community")}
            {user && desktopLink("/tracker", "Tracker")}
            {user && (user.role === "admin" || user.role === "moderator") && desktopLink("/admin", "Admin")}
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
                <span className="hidden xl:inline text-sm text-slate-500 pl-2 border-l border-slate-200">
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

      {/* Floating shortcut to the AI assistant (Module 9) */}
      {!isActive("/assistant") && !location.pathname.startsWith("/admin") && (
        <Link
          to="/assistant"
          aria-label="Ask the AI assistant"
          className="fixed bottom-20 right-4 z-30 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-indigo-600 px-5 text-sm font-semibold text-white shadow-lg hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-300 lg:bottom-6"
        >
          <span aria-hidden="true">✦</span> Ask
        </Link>
      )}

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-6 md:py-10">{children}</main>

      {/* Mobile: 4 main tabs + "More" sheet (< 1024px). New modules go in MORE_LINKS. */}
      {moreOpen && (
        <div className="lg:hidden fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label="More pages">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-slate-900/40"
            onClick={() => setMoreOpen(false)}
          />
          <div className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-white p-4 pb-20 shadow-xl">
            <p className="px-2 pb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">All pages</p>
            <ul className="grid grid-cols-2 gap-2">
              {MORE_LINKS.map((l) => (
                <li key={l.path}>
                  <Link
                    to={l.path}
                    onClick={() => setMoreOpen(false)}
                    aria-current={isActive(l.path) ? "page" : undefined}
                    className={`flex min-h-[48px] items-center rounded-xl px-4 text-sm font-medium ${
                      isActive(l.path) ? "bg-indigo-50 text-indigo-700" : "bg-slate-50 text-slate-800"
                    }`}
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
            {user && (user.role === "admin" || user.role === "moderator") && (
              <Link
                to="/admin"
                onClick={() => setMoreOpen(false)}
                className="mt-2 flex min-h-[48px] items-center rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white"
              >
                Admin console
              </Link>
            )}
            <div className="mt-3 border-t border-slate-200 pt-3">
              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    void handleLogout();
                  }}
                  className="flex min-h-[48px] w-full items-center rounded-xl px-4 text-sm font-semibold text-red-600 hover:bg-red-50"
                >
                  Log out ({user.full_name})
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link to="/login" onClick={() => setMoreOpen(false)} className="flex min-h-[48px] items-center justify-center rounded-xl border border-slate-300 text-sm font-semibold text-slate-800">
                    Log in
                  </Link>
                  <Link to="/register" onClick={() => setMoreOpen(false)} className="flex min-h-[48px] items-center justify-center rounded-xl bg-indigo-600 text-sm font-semibold text-white">
                    Sign up
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 z-50 flex justify-around items-center h-16"
        aria-label="Main"
      >
        {user ? mobileLink("/dashboard", "Home") : mobileLink("/login", "Log in")}
        {user ? mobileLink("/tracker", "Tracker") : mobileLink("/countries", "Countries")}
        {mobileLink("/scholarships", "Funding")}
        {user ? mobileLink("/profile", "Profile") : mobileLink("/register", "Sign up")}
        <button
          type="button"
          onClick={() => setMoreOpen((o) => !o)}
          aria-expanded={moreOpen}
          className={`flex flex-col items-center justify-center w-full h-full text-xs font-medium ${
            moreOpen ? "text-indigo-600" : "text-slate-500"
          }`}
        >
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}
