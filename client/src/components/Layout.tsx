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

// Each section's colour (see "Section colours" in index.css): a bright shade for the navy top
// bar, and a deeper one for the white bar at the bottom of phones.
const SECTION: Record<string, { line: string; text: string; bar: string }> = {
  "/dashboard": { line: "#FFFFFF", text: "text-ink-900", bar: "bg-ink-900" },
  "/explore": { line: "#59B6FB", text: "text-sky-700", bar: "bg-sky-600" },
  "/tracker": { line: "#47BA96", text: "text-pine-700", bar: "bg-pine-600" },
  "/scholarships": { line: "#EDB043", text: "text-gold-700", bar: "bg-gold-500" },
  "/guides": { line: "#47BA96", text: "text-pine-700", bar: "bg-pine-600" },
  "/visa": { line: "#EB7E6F", text: "text-stamp-700", bar: "bg-stamp-600" },
  "/community": { line: "#93B0F8", text: "text-avion-700", bar: "bg-avion-600" },
  "/admin": { line: "#FFFFFF", text: "text-ink-900", bar: "bg-ink-900" },
};

const MORE_LINKS: { path: string; label: string; hint: string; icon: IconName; tone: string }[] = [
  { path: "/guides", label: "Application guide", hint: "Step by step", icon: "book", tone: "bg-pine-600" },
  { path: "/compare", label: "Compare countries", hint: "Costs side by side", icon: "scale", tone: "bg-ink-900" },
  { path: "/visa", label: "Visa & departure", hint: "Checklists", icon: "plane", tone: "bg-stamp-600" },
  { path: "/community", label: "Community", hint: "Students helping students", icon: "users", tone: "bg-avion-600" },
  { path: "/assistant", label: "Ask the assistant", hint: "Questions answered", icon: "chat", tone: "bg-avion-700" },
  { path: "/universities", label: "Universities", hint: "Official sites", icon: "building", tone: "bg-sky-700" },
];

/** The logo: a navy square with a globe and an airmail edge (same drawing as public/icon.svg). */
export function BrandMark({ className = "h-9 w-9" }: { className?: string }) {
  // A globe with a gold point on it: somewhere you're heading.
  return (
    <svg viewBox="0 0 512 512" className={className} aria-hidden="true">
      <rect width="512" height="512" rx="120" fill="#0F2547" />
      <g fill="none" stroke="#ffffff" strokeLinecap="round" transform="translate(250 262)">
        <circle r="150" strokeWidth="26" />
        <ellipse rx="62" ry="150" strokeWidth="26" />
        <path d="M-150 0H150" strokeWidth="26" />
        <path d="M-128 -78H128M-128 78H128" strokeWidth="18" opacity="0.55" />
      </g>
      <circle cx="368" cy="148" r="48" fill="#E3A12F" stroke="#0F2547" strokeWidth="20" />
    </svg>
  );
}

const FOOTER: { title: string; color: string; links: [string, string][] }[] = [
  { title: "Explore", color: "#59B6FB", links: [["Destinations", "/explore"], ["Compare countries", "/compare"], ["Universities", "/universities"]] },
  { title: "Plan", color: "#EDB043", links: [["Scholarships", "/scholarships"], ["Application guide", "/guides"], ["Visa and departure", "/visa"]] },
  { title: "Get help", color: "#93B0F8", links: [["Ask a question", "/assistant"], ["Community", "/community"]] },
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
      className={`flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold transition focus:outline-none focus-visible:ring-4 focus-visible:ring-gold-300 ${
        user ? "bg-gold-400 text-ink-950 hover:bg-gold-300" : "bg-white/15 text-white hover:bg-white/25"
      } ${isActive("/profile") ? "ring-2 ring-white ring-offset-2 ring-offset-ink-900" : ""}`}
    >
      {user ? initials(user.full_name) : <Icon name="user" className="h-5 w-5" />}
    </button>
  );

  return (
    <div className="flex min-h-screen flex-col pb-16 lg:pb-0">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-ink-900 text-white dark:bg-[#081626]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
          <Link to={user ? "/dashboard" : "/explore"} className="flex items-center gap-2.5" aria-label="Beyond Borders home">
            <BrandMark className="h-9 w-9" />
            <span className="font-display whitespace-nowrap text-[20px] font-semibold tracking-tight text-white">Beyond Borders</span>
          </Link>

          <nav className="hidden h-16 items-stretch lg:flex" aria-label="Main">
            {tabs.map((t) =>
              t.needsLogin && !user ? null : (
                <Link
                  key={t.path}
                  to={t.path}
                  aria-current={isActive(t.path, t.match) ? "page" : undefined}
                  className={`relative flex h-16 items-center gap-2 px-3 text-sm font-semibold transition-colors ${
                    isActive(t.path, t.match) ? "text-white" : "text-white/70 hover:text-white"
                  }`}
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: SECTION[t.path]?.line }} aria-hidden="true" />
                  {isActive(t.path, t.match) && (
                    <motion.span layoutId="nav-line" className="absolute inset-x-3 bottom-0 h-1 rounded-t" style={{ backgroundColor: SECTION[t.path]?.line }} transition={{ type: "spring", stiffness: 500, damping: 40 }} />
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
                className={`relative flex h-16 items-center gap-2 whitespace-nowrap px-3 text-sm font-semibold transition-colors ${isActive(t.path) ? "text-white" : "text-white/70 hover:text-white"}`}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: SECTION[t.path]?.line }} aria-hidden="true" />
                {isActive(t.path) && (
                  <motion.span layoutId="nav-line" className="absolute inset-x-3 bottom-0 h-1 rounded-t" style={{ backgroundColor: SECTION[t.path]?.line }} transition={{ type: "spring", stiffness: 500, damping: 40 }} />
                )}
                {t.label}
              </Link>
            ))}
            {isStaff && (
              <Link to="/admin" className={`relative flex h-16 items-center px-3 text-sm font-semibold ${isActive("/admin") ? "text-white" : "text-white/70 hover:text-white"}`}>
                {isActive("/admin") && <span className="absolute inset-x-3 bottom-0 h-1 rounded-t bg-white" />}
                Admin
              </Link>
            )}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="hidden h-10 items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 text-sm text-white/85 transition-colors hover:bg-white/20 md:flex"
              aria-label="Quick search"
            >
              <Icon name="search" className="h-4 w-4" />
              <span className="hidden xl:inline">Search</span>
              <kbd className="whitespace-nowrap rounded border border-white/25 px-1.5 text-[11px] font-medium text-white/75">Ctrl K</kbd>
            </button>
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-full text-white/85 hover:bg-white/10 md:hidden"
              aria-label="Quick search"
            >
              <Icon name="search" />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="flex h-10 w-10 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/10"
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
              <Link to="/register" className="bb-btn bb-btn-gold hidden !min-h-0 h-10 !px-4 sm:inline-flex">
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
          aria-label="Ask the study-abroad assistant"
          className="bb-btn fixed bottom-20 right-4 z-30 h-12 min-w-[48px] gap-2 bg-avion-600 !px-3.5 text-white shadow-float hover:bg-avion-700 sm:!px-5 lg:bottom-6"
        >
          <Icon name="chat" className="h-5 w-5 sm:h-4 sm:w-4" /> <span className="hidden sm:inline">Ask a question</span>
        </Link>
      )}

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:py-10">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="mt-16 bg-ink-900 text-white dark:bg-[#081626]">
        <div className="grid h-1.5 grid-cols-5" aria-hidden="true">
          <span className="bg-[#59B6FB]" />
          <span className="bg-gold-400" />
          <span className="bg-pine-500" />
          <span className="bg-stamp-500" />
          <span className="bg-avion-500" />
        </div>
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-2.5">
              <BrandMark className="h-9 w-9" />
              <span className="font-display text-xl font-semibold">Beyond Borders</span>
            </div>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-white/65">
              Study-abroad planning for students in Pakistan: destinations, scholarships, applications and visas in one place.
            </p>
          </div>
          {FOOTER.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <p className="flex items-center gap-2 font-display text-sm font-semibold" style={{ color: col.color }}>
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: col.color }} aria-hidden="true" />
                {col.title}
              </p>
              <ul className="mt-3 space-y-2 text-sm">
                {col.links.map(([label, to]) => (
                  <li key={to}>
                    <Link to={to} className="text-white/75 hover:text-white">{label}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="border-t border-white/10">
          <p className="mx-auto max-w-6xl px-4 py-4 text-xs leading-relaxed text-white/50">
            Figures change often. Always confirm amounts and deadlines on the official university, scholarship or embassy website before you pay or apply.
          </p>
        </div>
      </footer>

      <AnimatePresence>
        {moreOpen && (
          <motion.div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="More pages" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <button type="button" aria-label="Close menu" className="absolute inset-0 bg-ink-950/40" onClick={() => setMoreOpen(false)} />
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 36 }}
              className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-white p-4 pb-24 shadow-float"
            >
              <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-200" aria-hidden="true" />
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {MORE_LINKS.map((l) => (
                  <li key={l.path}>
                    <Link
                      to={l.path}
                      aria-current={isActive(l.path) ? "page" : undefined}
                      className={`flex min-h-[56px] items-center gap-3 px-3 ${isActive(l.path) ? "bg-indigo-50" : ""}`}
                    >
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white ${l.tone}`}>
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
                <Link to="/admin" className="mt-3 flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-ink-900 text-sm font-semibold text-white dark:bg-avion-600">
                  <Icon name="shield" className="h-4 w-4" /> Admin console
                </Link>
              )}
              {user && (
                <button type="button" onClick={handleLogout} className="mt-2 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg text-sm font-semibold text-red-600 hover:bg-red-50">
                  <Icon name="logout" className="h-4 w-4" /> Log out
                </button>
              )}
              {!user && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Link to="/login" className="flex min-h-[48px] items-center justify-center rounded-lg border border-slate-300 text-sm font-semibold text-slate-800">Log in</Link>
                  <Link to="/register" className="flex min-h-[48px] items-center justify-center rounded-full bg-indigo-600 text-sm font-semibold text-white">Sign up</Link>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <nav className="fixed inset-x-0 bottom-0 z-50 flex h-16 items-stretch justify-around border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Main">
        {tabs.map((t) => {
          const active = isActive(t.path, t.match);
          return (
            <Link
              key={t.path}
              to={t.path}
              onClick={(e) => t.needsLogin && !user && needLogin(e)}
              aria-current={active ? "page" : undefined}
              className={`relative flex h-full w-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${active ? SECTION[t.path]?.text ?? "text-indigo-700" : "text-slate-500"}`}
            >
              {active && <motion.span layoutId="tab-line" className={`absolute top-0 h-1 w-10 rounded-b ${SECTION[t.path]?.bar ?? "bg-indigo-600"}`} transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
              <Icon name={t.icon} className="h-[22px] w-[22px]" strokeWidth={active ? 2.2 : 1.8} />
              {t.label}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen((o) => !o)}
          aria-expanded={moreOpen}
          className={`flex h-full w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${moreOpen ? "text-indigo-700" : "text-slate-500"}`}
        >
          <Icon name="grid" className="h-[22px] w-[22px]" />
          More
        </button>
      </nav>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
