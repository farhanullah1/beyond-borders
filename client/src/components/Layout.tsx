import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api, type User } from "../api/client";
import { applyTheme, currentTheme, type Theme } from "../lib/theme";
import { initials } from "../lib/user";
import { CommandPalette } from "./ui/CommandPalette";
import { Icon, type IconName } from "./ui/Icon";
import { useToast } from "./ui/Toast";

interface LayoutProps {
  user: User | null;
  onLogout: () => void;
  children: ReactNode;
}

// The student's own pages open in the dark "Personal planner" with a sidebar. Everything else
// is the public site with the white header.
const APP_PATHS = ["/dashboard", "/tracker", "/documents", "/profile"];

// Phone tabs (bottom bar), the same everywhere. Profile lives behind the avatar.
const TABS: { path: string; label: string; icon: IconName; needsLogin?: boolean; match?: string[] }[] = [
  { path: "/dashboard", label: "Home", icon: "home", needsLogin: true },
  { path: "/explore", label: "Explore", icon: "compass", match: ["/countries", "/universities", "/professors", "/compare"] },
  { path: "/tracker", label: "Tracker", icon: "list", needsLogin: true },
  { path: "/scholarships", label: "Funding", icon: "wallet" },
];

// Laptop header links. "wide" ones only show on wider screens (they are in "More" too).
const NAV: { path: string; label: string; needsLogin?: boolean; wide?: boolean; match?: string[] }[] = [
  { path: "/dashboard", label: "Dashboard", needsLogin: true },
  { path: "/explore", label: "Explore", match: ["/countries", "/compare"] },
  { path: "/scholarships", label: "Scholarships" },
  { path: "/universities", label: "Universities" },
  { path: "/professors", label: "Professors" },
  { path: "/visa", label: "Visa" },
  { path: "/guides", label: "Guides", wide: true },
  { path: "/community", label: "Community", wide: true },
];

// Each section's colour (see "section colours" in index.css): the line under the open link,
// and the text and bar of the phone tab.
const SECTION: Record<string, { line: string; text: string; bar: string }> = {
  "/dashboard": { line: "#0E1A33", text: "text-ink-900", bar: "bg-ink-900" },
  "/explore": { line: "#1764D0", text: "text-sky-700", bar: "bg-sky-700" },
  "/tracker": { line: "#0B7A3B", text: "text-pine-700", bar: "bg-pine-600" },
  "/scholarships": { line: "#F5B320", text: "text-gold-700", bar: "bg-gold-500" },
  "/universities": { line: "#1764D0", text: "text-sky-700", bar: "bg-sky-700" },
  "/professors": { line: "#1764D0", text: "text-sky-700", bar: "bg-sky-700" },
  "/guides": { line: "#0B7A3B", text: "text-pine-700", bar: "bg-pine-600" },
  "/visa": { line: "#C4321F", text: "text-stamp-700", bar: "bg-stamp-600" },
  "/community": { line: "#1F55E0", text: "text-avion-700", bar: "bg-avion-600" },
  "/admin": { line: "#0E1A33", text: "text-ink-900", bar: "bg-ink-900" },
};

const MORE_LINKS: { path: string; label: string; hint: string; icon: IconName; tone: string }[] = [
  { path: "/guides", label: "Application guide", hint: "Step by step", icon: "book", tone: "bg-pine-600" },
  { path: "/universities", label: "Universities", hint: "Official sites", icon: "building", tone: "bg-sky-700" },
  { path: "/professors", label: "Professors", hint: "Find a supervisor", icon: "cap", tone: "bg-sky-700" },
  { path: "/visa", label: "Visa and departure", hint: "Checklists", icon: "shield", tone: "bg-stamp-600" },
  { path: "/documents", label: "Documents", hint: "SOP, CV and letters", icon: "file", tone: "bg-pine-600" },
  { path: "/compare", label: "Compare countries", hint: "Costs side by side", icon: "scale", tone: "bg-ink-900" },
  { path: "/community", label: "Community", hint: "Students helping students", icon: "users", tone: "bg-avion-600" },
  { path: "/assistant", label: "Ask the assistant", hint: "Questions answered", icon: "chat", tone: "bg-avion-700" },
];

// Sidebar of the student's area.
const APP_NAV: { title: string; links: { path: string; label: string; icon: IconName; match?: string[] }[] }[] = [
  {
    title: "Your plan",
    links: [
      { path: "/dashboard", label: "Dashboard", icon: "home" },
      { path: "/tracker", label: "Applications", icon: "list" },
      { path: "/documents", label: "Documents", icon: "file" },
      { path: "/profile", label: "Profile", icon: "user" },
    ],
  },
  {
    title: "Explore",
    links: [
      { path: "/scholarships", label: "Scholarships", icon: "wallet" },
      { path: "/universities", label: "Universities", icon: "building" },
      { path: "/professors", label: "Professors", icon: "cap" },
      { path: "/explore", label: "Countries", icon: "globe" },
      { path: "/visa", label: "Visa", icon: "shield" },
      { path: "/guides", label: "Guides", icon: "book" },
      { path: "/community", label: "Community", icon: "users" },
      { path: "/assistant", label: "Assistant", icon: "chat" },
    ],
  },
];

/** The logo: a cobalt square with a bridge over the border and a yellow sun (same drawing as public/icon.svg). */
export function BrandMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 34 34" className={className} aria-hidden="true">
      <rect width="34" height="34" rx="10" fill="#1F55E0" />
      <path d="M8 24C10.5 13.5 23.5 13.5 26 24" fill="none" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="25" cy="10.5" r="3.4" fill="#FFC53D" />
    </svg>
  );
}

const FOOTER: { title: string; color: string; links: [string, string][] }[] = [
  { title: "Explore", color: "#1764D0", links: [["Scholarships", "/scholarships"], ["Universities", "/universities"], ["Professors", "/professors"], ["Countries", "/explore"], ["Visa guides", "/visa"]] },
  { title: "Plan", color: "#F5B320", links: [["Application tracker", "/tracker"], ["Documents", "/documents"], ["Application guide", "/guides"], ["Compare countries", "/compare"]] },
  { title: "Get help", color: "#0B7A3B", links: [["Ask the assistant", "/assistant"], ["Community", "/community"]] },
];

/** Day (white and blue) or Night (dark navy) for the whole site, in the student's sidebar. */
function DayNight({ theme, onChange }: { theme: Theme; onChange: (t: Theme) => void }) {
  const option = (value: Theme, label: string, icon: "sun" | "moon") => {
    const on = theme === value;
    return (
      <button
        type="button"
        onClick={() => onChange(value)}
        aria-pressed={on}
        className={`flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-[9px] text-sm font-bold transition-colors ${
          on
            ? "bg-[color:var(--app-switch-on)] text-[color:var(--app-active-text)] shadow-[0_1px_2px_rgba(14,26,51,0.12)]"
            : "text-[color:var(--app-muted)] hover:text-[color:var(--app-text)]"
        }`}
      >
        <Icon name={icon} className="h-4 w-4" strokeWidth={2.2} />
        {label}
      </button>
    );
  };
  return (
    <div role="group" aria-label="Day or Night look" className="flex gap-1 rounded-xl border border-[color:var(--app-side-line)] bg-[color:var(--app-bg)] p-1">
      {option("light", "Day", "sun")}
      {option("dark", "Night", "moon")}
    </div>
  );
}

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

  // Day: white and blue (the default). Night: dark navy. Remembered on this device.
  // A title for each main page (browser tab and search results). Detail pages set their own
  // title (the scholarship's or university's name) once they have loaded.
  useEffect(() => {
    const titles: [string, string][] = [
      ["/scholarships", "Scholarships for Pakistani students"], ["/universities", "Universities abroad"],
      ["/visa", "Student visa guides"], ["/guides", "Step-by-step study abroad guides"], ["/community", "Community"],
      ["/assistant", "Study abroad assistant"], ["/compare", "Compare countries"], ["/professors", "Find a supervisor"],
      ["/dashboard", "Dashboard"], ["/tracker", "Applications"], ["/documents", "Documents"], ["/profile", "Profile"],
      ["/login", "Sign in"], ["/register", "Create your account"],
    ];
    const hit = titles.find(([path]) => location.pathname === path);
    document.title = hit ? `${hit[1]} | Beyond Borders` : location.pathname === "/" || location.pathname === "/explore"
      ? "Beyond Borders: scholarships, universities and visas for students from Pakistan" : document.title;
  }, [location.pathname]);

  // On the homepage the floating "Ask the assistant" button waits until the search bar has
  // scrolled away, so it never covers the Search button or the globe.
  const onHome = location.pathname === "/" || location.pathname === "/explore";
  const [pastHero, setPastHero] = useState(false);
  useEffect(() => {
    if (!onHome) return;
    const check = () => setPastHero(window.scrollY > 760);
    check();
    window.addEventListener("scroll", check, { passive: true });
    return () => window.removeEventListener("scroll", check);
  }, [onHome]);

  function chooseTheme(next: Theme) {
    applyTheme(next);
    setTheme(next);
  }
  function toggleTheme() {
    chooseTheme(theme === "dark" ? "light" : "dark");
  }

  const isActive = (path: string, match: string[] = []) =>
    [path, ...match].some((p) => location.pathname === p || location.pathname.startsWith(`${p}/`));

  const isStaff = user && (user.role === "admin" || user.role === "moderator");
  const inApp = Boolean(user) && APP_PATHS.some((p) => isActive(p));
  const onExplore = isActive("/explore");

  const page = (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={location.pathname} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
        {children}
      </motion.div>
    </AnimatePresence>
  );

  const moreSheet = (
    <AnimatePresence>
      {moreOpen && (
        <motion.div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="More pages" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-ink-950/50" onClick={() => setMoreOpen(false)} />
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
                  <Link to={l.path} aria-current={isActive(l.path) ? "page" : undefined} className={`flex min-h-[56px] items-center gap-3 px-3 ${isActive(l.path) ? "bg-indigo-50" : ""}`}>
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
              <Link to="/admin" className="mt-3 flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-ink-900 text-sm font-semibold text-white dark:bg-avion-600">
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
                <Link to="/login" className="flex min-h-[48px] items-center justify-center rounded-xl border border-slate-300 text-sm font-semibold text-slate-800">Sign in</Link>
                <Link to="/register" className="bb-btn bb-btn-primary">Create account</Link>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  const bottomBar = (
    <nav
      className={`fixed inset-x-0 bottom-0 z-50 flex h-16 items-stretch justify-around border-t pb-[env(safe-area-inset-bottom)] lg:hidden ${
        inApp ? "border-[color:var(--app-side-line)] bg-[color:var(--app-side)]" : "border-slate-200 bg-white"
      }`}
      aria-label="Main"
    >
      {TABS.map((t) => {
        const active = isActive(t.path, t.match);
        const color = inApp ? (active ? "text-[color:var(--app-accent)]" : "text-[color:var(--app-muted)]") : active ? SECTION[t.path]?.text ?? "text-avion-700" : "text-slate-500";
        return (
          <Link
            key={t.path}
            to={t.path}
            onClick={(e) => t.needsLogin && !user && needLogin(e)}
            aria-current={active ? "page" : undefined}
            className={`relative flex h-full w-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${color}`}
          >
            {active && <motion.span layoutId="tab-line" className={`absolute top-0 h-1 w-10 rounded-b ${inApp ? "bg-[color:var(--app-accent)]" : SECTION[t.path]?.bar ?? "bg-avion-600"}`} transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
            <Icon name={t.icon} className="h-[22px] w-[22px]" strokeWidth={active ? 2.2 : 1.8} />
            {t.label}
          </Link>
        );
      })}
      <button
        type="button"
        onClick={() => setMoreOpen((o) => !o)}
        aria-expanded={moreOpen}
        className={`flex h-full w-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
          moreOpen ? (inApp ? "text-[color:var(--app-accent)]" : "text-avion-700") : inApp ? "text-[color:var(--app-muted)]" : "text-slate-500"
        }`}
      >
        <Icon name="grid" className="h-[22px] w-[22px]" />
        More
      </button>
    </nav>
  );

  // ------------------------------------------------------------------ student's area
  if (inApp && user) {
    return (
      <div className="bb-app flex min-h-screen">
        <aside className="sticky top-0 hidden h-screen w-[256px] shrink-0 flex-col gap-7 overflow-y-auto border-r border-[color:var(--app-side-line)] bg-[color:var(--app-side)] px-4 py-6 lg:flex">
          <Link to="/dashboard" className="flex items-center gap-2.5 px-2" aria-label="Beyond Borders: dashboard">
            <BrandMark className="h-9 w-9" />
            <span className="whitespace-nowrap text-[18px] font-extrabold text-[color:var(--app-text)]">Beyond Borders</span>
          </Link>
          {APP_NAV.map((group) => (
            <nav key={group.title} aria-label={group.title} className="flex flex-col gap-1">
              <p className="mb-1 px-3 text-xs font-bold text-[color:var(--app-faint)]">{group.title}</p>
              {group.links.map((l) => {
                const active = isActive(l.path, l.match);
                return (
                  <Link
                    key={l.path}
                    to={l.path}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-[44px] items-center gap-3 rounded-[10px] px-3 text-[15px] transition-colors ${
                      active ? "bg-[color:var(--app-active)] font-bold text-[color:var(--app-active-text)]" : "font-semibold text-[color:var(--app-text-3)] hover:bg-[color:var(--app-hover)] hover:text-[color:var(--app-text)]"
                    }`}
                  >
                    <Icon name={l.icon} className="h-[18px] w-[18px]" strokeWidth={2} />
                    {l.label}
                  </Link>
                );
              })}
            </nav>
          ))}
          {isStaff && (
            <Link to="/admin" className="flex min-h-[44px] items-center gap-3 rounded-[10px] px-3 text-[15px] font-semibold text-[color:var(--app-text-3)] hover:bg-[color:var(--app-hover)] hover:text-[color:var(--app-text)]">
              <Icon name="shield" className="h-[18px] w-[18px]" strokeWidth={2} />
              Admin console
            </Link>
          )}
          <div className="mt-auto">
            <DayNight theme={theme} onChange={chooseTheme} />
          </div>
          <div className="-mt-4 flex items-center gap-3 rounded-xl border border-[color:var(--app-side-line)] bg-[color:var(--app-card)] p-3">
            <Link to="/profile" className="flex min-w-0 flex-1 items-center gap-3" aria-label={`My profile (${user.full_name})`}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FFC24D] text-sm font-extrabold text-[#0B1630]">{initials(user.full_name)}</span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold text-[color:var(--app-text)]">{user.full_name}</span>
                <span className="block truncate text-xs text-[color:var(--app-muted)]">Your profile</span>
              </span>
            </Link>
            <button type="button" onClick={handleLogout} aria-label="Log out" title="Log out" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[color:var(--app-muted)] hover:bg-[color:var(--app-active)] hover:text-[color:var(--app-text)]">
              <Icon name="logout" className="h-[18px] w-[18px]" />
            </button>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col pb-16 lg:pb-0">
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-[color:var(--app-side-line)] bg-[color:var(--app-head)] px-4 backdrop-blur lg:hidden">
            <Link to="/dashboard" className="flex items-center gap-2" aria-label="Beyond Borders: dashboard">
              <BrandMark className="h-8 w-8" />
              <span className="text-[17px] font-extrabold text-[color:var(--app-text)]">Beyond Borders</span>
            </Link>
            <span className="flex items-center gap-1">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === "dark" ? "Switch to Day: white and blue" : "Switch to Night: dark navy"}
                title={theme === "dark" ? "Day" : "Night"}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-[color:var(--app-text-3)] hover:bg-[color:var(--app-active)]"
              >
                <Icon name={theme === "dark" ? "sun" : "moon"} />
              </button>
              <button type="button" onClick={() => setPaletteOpen(true)} aria-label="Quick search" className="flex h-10 w-10 items-center justify-center rounded-lg text-[color:var(--app-text-3)] hover:bg-[color:var(--app-active)]">
                <Icon name="search" />
              </button>
              <Link to="/profile" aria-label={`My profile (${user.full_name})`} className="flex h-9 w-9 items-center justify-center rounded-full bg-[#FFC24D] text-xs font-extrabold text-[#0B1630]">
                {initials(user.full_name)}
              </Link>
            </span>
          </header>
          <main className="w-full flex-1 px-4 py-6 md:px-8 md:py-8">{page}</main>
        </div>

        {moreSheet}
        {bottomBar}
        <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      </div>
    );
  }

  // ------------------------------------------------------------------ public site
  const avatar = user ? (
    <button
      type="button"
      onClick={() => navigate("/profile")}
      aria-label={`My profile (${user.full_name})`}
      title={user.full_name}
      className={`flex h-10 w-10 items-center justify-center rounded-full bg-gold-400 text-sm font-extrabold text-ink-950 transition hover:bg-gold-300 focus:outline-none focus-visible:ring-4 focus-visible:ring-avion-200 ${
        isActive("/profile") ? "ring-2 ring-avion-600 ring-offset-2" : ""
      }`}
    >
      {initials(user.full_name)}
    </button>
  ) : (
    <button
      type="button"
      onClick={() => needLogin()}
      aria-label="You are not logged in. Log in"
      title="Log in"
      className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-700 hover:bg-ink-100 dark:text-white/85 dark:hover:bg-white/10 sm:hidden"
    >
      <Icon name="user" className="h-5 w-5" />
    </button>
  );

  return (
    <div className="flex min-h-screen flex-col pb-16 lg:pb-0">
      <header className="sticky top-0 z-30 border-b border-ink-200 bg-white/95 backdrop-blur dark:border-white/10 dark:bg-[#0B1630]/95">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4">
          <Link to={user ? "/dashboard" : "/explore"} className="flex shrink-0 items-center gap-2.5" aria-label="Beyond Borders home">
            <BrandMark className="h-9 w-9" />
            <span className="whitespace-nowrap text-[19px] font-extrabold tracking-tight text-ink-900 dark:text-white">Beyond Borders</span>
          </Link>

          <nav className="ml-4 hidden h-16 items-stretch lg:flex" aria-label="Main">
            {NAV.map((t) =>
              t.needsLogin && !user ? null : (
                <Link
                  key={t.path}
                  to={t.path}
                  aria-current={isActive(t.path, t.match) ? "page" : undefined}
                  className={`relative h-16 items-center whitespace-nowrap px-2 text-[14.5px] font-semibold transition-colors ${t.wide ? "hidden xl:flex" : "flex"} ${
                    isActive(t.path, t.match) ? "text-ink-900 dark:text-white" : "text-ink-600 hover:text-ink-900 dark:text-white/70 dark:hover:text-white"
                  }`}
                >
                  {isActive(t.path, t.match) && (
                    <motion.span layoutId="nav-line" className="absolute inset-x-2.5 bottom-0 h-[3px] rounded-t" style={{ backgroundColor: SECTION[t.path]?.line }} transition={{ type: "spring", stiffness: 500, damping: 40 }} />
                  )}
                  {t.label}
                </Link>
              )
            )}
            {isStaff && (
              <Link to="/admin" className={`relative hidden h-16 items-center px-2.5 text-[14.5px] font-semibold xl:flex ${isActive("/admin") ? "text-ink-900 dark:text-white" : "text-ink-600 hover:text-ink-900 dark:text-white/70"}`}>
                {isActive("/admin") && <span className="absolute inset-x-2.5 bottom-0 h-[3px] rounded-t bg-ink-900 dark:bg-white" />}
                Admin
              </Link>
            )}
          </nav>

          <div className="ml-auto flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="flex h-10 items-center gap-2 rounded-xl px-2.5 text-sm font-semibold text-ink-700 transition-colors hover:bg-ink-100 dark:text-white/85 dark:hover:bg-white/10"
              aria-label="Quick search"
              title="Search (Ctrl K)"
            >
              <Icon name="search" className="h-5 w-5" />
              <span className="hidden 2xl:inline">Search</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-700 transition-colors hover:bg-ink-100 dark:text-white/85 dark:hover:bg-white/10"
              aria-label={theme === "dark" ? "Switch to Day: white and blue" : "Switch to Night: dark navy"}
              title={theme === "dark" ? "Day" : "Night"}
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span key={theme} initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} transition={{ duration: 0.2 }}>
                  <Icon name={theme === "dark" ? "sun" : "moon"} />
                </motion.span>
              </AnimatePresence>
            </button>
            {!user && (
              <>
                <Link to="/login" className="whitespace-nowrap hidden h-10 items-center rounded-xl px-3 text-[14.5px] font-bold text-ink-800 hover:bg-ink-100 dark:text-white dark:hover:bg-white/10 sm:flex">
                  Sign in
                </Link>
                <Link to="/register" className="bb-btn bb-btn-primary hidden !min-h-0 h-10 !px-4 !text-[14.5px] sm:inline-flex">
                  Create free account
                </Link>
              </>
            )}
            {avatar}
          </div>
        </div>
      </header>

      {!isActive("/assistant") && !location.pathname.startsWith("/admin") && !(onHome && !pastHero) && (
        <Link
          to="/assistant"
          aria-label="Ask the study-abroad assistant"
          className="bb-btn bb-btn-primary fixed bottom-20 right-4 z-30 h-12 min-w-[48px] gap-2 !rounded-full !px-3.5 shadow-float sm:!px-5 lg:bottom-6"
        >
          <Icon name="chat" className="h-5 w-5 sm:h-4 sm:w-4" /> <span className="hidden sm:inline">Ask the assistant</span>
        </Link>
      )}

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:py-10">{page}</main>

      <footer className={`border-t border-ink-200 bg-white dark:border-white/10 dark:bg-[#0B1630] ${onExplore ? "" : "mt-16"}`}>
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:grid-cols-2 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-2.5">
              <BrandMark className="h-9 w-9" />
              <span className="text-lg font-extrabold text-ink-900 dark:text-white">Beyond Borders</span>
            </div>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-ink-600 dark:text-white/65">
              Scholarships, universities and visa steps for students from Pakistan who want to study abroad.
            </p>
          </div>
          {FOOTER.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <p className="flex items-center gap-2 text-sm font-extrabold text-ink-900 dark:text-white">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: col.color }} aria-hidden="true" />
                {col.title}
              </p>
              <ul className="mt-3 space-y-2 text-sm">
                {col.links.map(([label, to]) => (
                  <li key={to}>
                    <Link to={to} className="text-ink-600 hover:text-ink-900 dark:text-white/70 dark:hover:text-white">{label}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="border-t border-ink-200 dark:border-white/10">
          <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-x-6 gap-y-1 px-4 py-4 text-xs leading-relaxed text-ink-500 dark:text-white/50">
            <span>© {new Date().getFullYear()} Beyond Borders</span>
            <span>Figures change often. Always confirm amounts and deadlines on the official website before you pay or apply.</span>
          </div>
        </div>
      </footer>

      {moreSheet}
      {bottomBar}
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
