import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api, type User } from "../api/client";
import { applyTheme, currentTheme } from "../lib/theme";
import { initials } from "../lib/user";
import { CommandPalette } from "./ui/CommandPalette";
import { Icon, type IconName } from "./ui/Icon";
import { useToast } from "./ui/Toast";

interface LayoutProps {
  user: User | null;
  onLogout: () => void;
  children: ReactNode;
}

// Main tabs: same on laptop (top) and phone (bottom). Profile lives behind the avatar.
const TABS: { path: string; label: string; icon: IconName; needsLogin?: boolean; match?: string[] }[] = [
  { path: "/dashboard", label: "Home", icon: "home", needsLogin: true },
  { path: "/explore", label: "Explore", icon: "compass", match: ["/countries", "/universities", "/professors", "/compare"] },
  { path: "/tracker", label: "Tracker", icon: "list", needsLogin: true },
  { path: "/scholarships", label: "Funding", icon: "wallet" },
];

const DESKTOP_EXTRA = [
  { path: "/guides", label: "Guide" },
  { path: "/visa", label: "Visa" },
  { path: "/community", label: "Community" },
];

const MORE_LINKS: { path: string; label: string; hint: string; icon: IconName }[] = [
  { path: "/guides", label: "Application guide", hint: "Step by step", icon: "book" },
  { path: "/compare", label: "Compare countries", hint: "Costs side by side", icon: "scale" },
  { path: "/visa", label: "Visa & departure", hint: "Checklists", icon: "plane" },
  { path: "/community", label: "Community", hint: "Ask and answer", icon: "chat" },
  { path: "/assistant", label: "AI assistant", hint: "Ask anything", icon: "sparkle" },
  { path: "/universities", label: "Universities", hint: "Official sites", icon: "building" },
];

export function Layout({ user, onLogout, children }: LayoutProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [theme, setTheme] = useState(currentTheme());
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();

  useEffect(() => {
    setMoreOpen(false);
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  // Ctrl+K / Cmd+K opens quick search from anywhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  async function handleLogout() {
    await api.logout().catch(() => undefined);
    onLogout();
    toast({ title: "Logged out", body: "See you soon!", tone: "success" });
    navigate("/login");
  }

  function needLogin(e?: { preventDefault: () => void }) {
    e?.preventDefault();
    toast({ title: "You are not logged in", body: "Log in to see your profile and applications.", tone: "warning" });
    navigate("/login");
  }

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    applyTheme(next);
    setTheme(next);
  }

  const isActive = (path: string, match: string[] = []) =>
    [path, ...match].some((p) => location.pathname === p || location.pathname.startsWith(`${p}/`));

  const isStaff = user && (user.role === "admin" || user.role === "moderator");
  const tabs = TABS;

  // Spec: tapping the round initials button opens the Profile page; logged out, it says so
  // and goes to the login page.
  const avatar = (
    <button
      type="button"
      onClick={() => (user ? navigate("/profile") : needLogin())}
      aria-label={user ? `My profile (${user.full_name})` : "You are not logged in. Log in"}
      title={user ? user.full_name : "Log in"}
      className={`relative flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold tracking-wide text-white shadow-lg shadow-indigo-500/30 ring-2 ring-white transition hover:scale-105 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-300 ${
        user ? "bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500" : "bg-slate-400"
      } ${isActive("/profile") ? "ring-indigo-300" : ""}`}
    >
      {user ? initials(user.full_name) : <Icon name="user" className="h-5 w-5" />}
      {user && <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-400" aria-hidden="true" />}
    </button>
  );

  return (
    <div className="flex min-h-screen flex-col pb-20 lg:pb-0">
      <header className="bb-glass sticky top-0 z-30 border-b border-slate-200/70">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
          <Link to={user ? "/dashboard" : "/explore"} className="flex items-center gap-2.5" aria-label="Beyond Borders home">
            <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 text-lg font-black text-white shadow-lg shadow-indigo-500/30">
              <Icon name="globe" className="h-5 w-5" strokeWidth={2} />
            </span>
            <span className="whitespace-nowrap text-lg font-extrabold tracking-tight text-slate-900">
              Beyond <span className="bb-gradient-text">Borders</span>
            </span>
          </Link>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
            {tabs.map((t) =>
              t.needsLogin && !user ? null : (
                <Link
                  key={t.path}
                  to={t.path}
                  aria-current={isActive(t.path, t.match) ? "page" : undefined}
                  className={`relative rounded-lg px-3 py-2 text-sm font-medium transition ${
                    isActive(t.path, t.match) ? "text-indigo-700" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {isActive(t.path, t.match) && (
                    <motion.span layoutId="nav-pill" className="absolute inset-0 -z-10 rounded-lg bg-indigo-50" transition={{ type: "spring", stiffness: 500, damping: 38 }} />
                  )}
                  {t.label}
                </Link>
              )
            )}
            {DESKTOP_EXTRA.map((t) => (
              <Link
                key={t.path}
                to={t.path}
                aria-current={isActive(t.path) ? "page" : undefined}
                className={`relative whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition ${isActive(t.path) ? "text-indigo-700" : "text-slate-600 hover:text-slate-900"}`}
              >
                {isActive(t.path) && (
                  <motion.span layoutId="nav-pill" className="absolute inset-0 -z-10 rounded-lg bg-indigo-50" transition={{ type: "spring", stiffness: 500, damping: 38 }} />
                )}
                {t.label}
              </Link>
            ))}
            {isStaff && (
              <Link to="/admin" className={`rounded-lg px-3 py-2 text-sm font-medium ${isActive("/admin") ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:text-slate-900"}`}>
                Admin
              </Link>
            )}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="hidden h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-3 text-sm text-slate-500 transition hover:border-indigo-300 md:flex"
              aria-label="Quick search"
            >
              <Icon name="search" className="h-4 w-4" />
              <span className="hidden xl:inline">Search</span>
              <kbd className="whitespace-nowrap rounded-md bg-slate-100 px-1.5 text-[11px] font-semibold text-slate-500">Ctrl K</kbd>
            </button>
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 md:hidden"
              aria-label="Quick search"
            >
              <Icon name="search" />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="flex h-10 w-10 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100"
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              title={theme === "dark" ? "Light mode" : "Dark mode"}
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span key={theme} initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} transition={{ duration: 0.2 }}>
                  <Icon name={theme === "dark" ? "sun" : "moon"} />
                </motion.span>
              </AnimatePresence>
            </button>
            {!user && (
              <Link to="/register" className="hidden h-10 items-center rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:brightness-110 sm:inline-flex">
                Sign up
              </Link>
            )}
            {avatar}
          </div>
        </div>
      </header>

      {!isActive("/assistant") && !location.pathname.startsWith("/admin") && (
        <Link
          to="/assistant"
          aria-label="Ask the AI assistant"
          className="bb-pulse fixed bottom-24 right-4 z-30 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-fuchsia-600 px-5 text-sm font-semibold text-white shadow-xl shadow-fuchsia-500/25 transition hover:scale-105 lg:bottom-6"
        >
          <Icon name="sparkle" className="h-4 w-4" /> Ask
        </Link>
      )}

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:py-10">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </main>

      <AnimatePresence>
        {moreOpen && (
          <motion.div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="More pages" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <button type="button" aria-label="Close menu" className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setMoreOpen(false)} />
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 36 }}
              className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-white p-4 pb-24 shadow-2xl"
            >
              <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-200" aria-hidden="true" />
              <ul className="grid grid-cols-2 gap-2">
                {MORE_LINKS.map((l) => (
                  <li key={l.path}>
                    <Link
                      to={l.path}
                      aria-current={isActive(l.path) ? "page" : undefined}
                      className={`flex min-h-[60px] items-center gap-3 rounded-2xl px-3 ${isActive(l.path) ? "bg-indigo-50" : "bg-slate-50"}`}
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-indigo-600 shadow-sm">
                        <Icon name={l.icon} className="h-[18px] w-[18px]" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-slate-900">{l.label}</span>
                        <span className="block truncate text-xs text-slate-500">{l.hint}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              {isStaff && (
                <Link to="/admin" className="mt-2 flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 text-sm font-semibold text-white">
                  <Icon name="shield" className="h-4 w-4" /> Admin console
                </Link>
              )}
              {user && (
                <button type="button" onClick={handleLogout} className="mt-2 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold text-red-600 hover:bg-red-50">
                  <Icon name="logout" className="h-4 w-4" /> Log out
                </button>
              )}
              {!user && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Link to="/login" className="flex min-h-[48px] items-center justify-center rounded-2xl border border-slate-300 text-sm font-semibold text-slate-800">Log in</Link>
                  <Link to="/register" className="flex min-h-[48px] items-center justify-center rounded-2xl bg-indigo-600 text-sm font-semibold text-white">Sign up</Link>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <nav className="bb-glass fixed inset-x-3 bottom-3 z-50 flex h-16 items-center justify-around rounded-2xl border border-slate-200/70 shadow-xl shadow-slate-900/10 lg:hidden" aria-label="Main">
        {tabs.map((t) => {
          const active = isActive(t.path, t.match);
          return (
            <Link
              key={t.path}
              to={t.path}
              onClick={(e) => t.needsLogin && !user && needLogin(e)}
              aria-current={active ? "page" : undefined}
              className={`relative flex h-full w-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${active ? "text-indigo-600" : "text-slate-500"}`}
            >
              {active && <motion.span layoutId="tab-dot" className="absolute top-1.5 h-1 w-6 rounded-full bg-gradient-to-r from-indigo-500 to-fuchsia-500" />}
              <Icon name={t.icon} className="h-[22px] w-[22px]" strokeWidth={active ? 2.2 : 1.8} />
              {t.label}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen((o) => !o)}
          aria-expanded={moreOpen}
          className={`flex h-full w-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${moreOpen ? "text-indigo-600" : "text-slate-500"}`}
        >
          <Icon name="grid" className="h-[22px] w-[22px]" />
          More
        </button>
      </nav>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
