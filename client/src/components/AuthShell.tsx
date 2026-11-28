import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { Icon } from "./ui/Icon";

const POINTS = [
  { icon: "globe" as const, text: "Countries, costs and visas on an interactive map" },
  { icon: "sparkle" as const, text: "Scholarships matched to your profile" },
  { icon: "list" as const, text: "Every application, deadline and document in one tracker" },
];

// Split layout for Login / Sign-up: brand panel on laptops, compact card on phones.
export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="mx-auto grid max-w-5xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl shadow-indigo-500/10 lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 p-10 text-white lg:block">
        <div className="absolute -left-20 -top-20 h-72 w-72 rounded-full bg-white/10 blur-3xl" aria-hidden="true" />
        <div className="absolute -bottom-24 right-0 h-72 w-72 rounded-full bg-cyan-300/20 blur-3xl" aria-hidden="true" />
        <motion.svg
          viewBox="0 0 24 24"
          className="absolute -right-16 bottom-6 h-80 w-80 text-white/10"
          fill="none"
          stroke="currentColor"
          strokeWidth="0.6"
          animate={{ rotate: 360 }}
          transition={{ duration: 120, repeat: Infinity, ease: "linear" }}
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="10" />
          <path d="M2 12h20M12 2c3 3 4.5 6.5 4.5 10S15 19 12 22c-3-3-4.5-6.5-4.5-10S9 5 12 2Z" />
          <path d="M4 7h16M4 17h16" />
        </motion.svg>
        <p className="relative text-sm font-bold uppercase tracking-[0.25em] text-white/70">Beyond Borders</p>
        <h2 className="relative mt-6 text-4xl font-extrabold leading-tight">Your study-abroad journey, beautifully organised.</h2>
        <ul className="relative mt-10 space-y-4">
          {POINTS.map((p, i) => (
            <motion.li key={p.text} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + i * 0.12 }} className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur">
                <Icon name={p.icon} className="h-5 w-5" />
              </span>
              <span className="text-sm font-medium text-white/90">{p.text}</span>
            </motion.li>
          ))}
        </ul>
      </div>
      <div className="p-6 sm:p-10">
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">{title}</h1>
        <p className="mb-6 mt-1 text-sm text-slate-500">{subtitle}</p>
        {children}
      </div>
    </div>
  );
}

export function GoogleButton({ href }: { href: string }) {
  return (
    <a
      href={href}
      className="flex min-h-[52px] w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white text-base font-semibold text-slate-800 shadow-sm transition hover:-translate-y-0.5 hover:border-slate-400 hover:shadow-md"
    >
      <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden="true">
        <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
        <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
        <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
        <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
      </svg>
      Continue with Google
    </a>
  );
}

export const GOOGLE_ERRORS: Record<string, string> = {
  cancelled: "Google sign-in was cancelled.",
  expired: "That sign-in link expired. Please try again.",
  failed: "Google sign-in didn't work this time. Please try again.",
  unverified: "Your Google email isn't verified, so we can't use it.",
  unavailable: "Google sign-in isn't set up yet. Use email and password for now.",
  suspended: "This account has been suspended. Contact the Beyond Borders team.",
};
