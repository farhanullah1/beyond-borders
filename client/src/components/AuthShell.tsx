import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { api, type Country } from "../api/client";
import { BrandMark } from "./Layout";
import { Icon } from "./ui/Icon";

const Globe = lazy(() => import("./Globe").then((m) => ({ default: m.Globe })));

const POINTS = [
  { icon: "globe" as const, text: "Compare countries on costs, visas and work rights" },
  { icon: "wallet" as const, text: "Find scholarships that fit your grades and subject" },
  { icon: "list" as const, text: "Track every application, deadline and document" },
];

// Login / sign-up. On laptops a navy panel with a slowly turning globe sits beside the form.
export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const [countries, setCountries] = useState<Country[]>([]);
  useEffect(() => {
    if (window.matchMedia?.("(min-width: 1024px)").matches) {
      api.listCountries({}).then((r) => setCountries(r.data)).catch(() => undefined);
    }
  }, []);

  return (
    <div className="mx-auto grid max-w-5xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-card lg:grid-cols-[0.95fr_1.05fr]">
      <div className="relative hidden min-h-[620px] overflow-hidden bg-ink-900 p-10 text-white dark:bg-[#0b1a2e] lg:flex lg:flex-col">
        <div className="relative z-10 flex items-center gap-2.5">
          <BrandMark className="h-9 w-9" />
          <span className="font-display text-xl font-semibold">Beyond Borders</span>
        </div>
        <h2 className="relative z-10 mt-12 max-w-[17ch] text-[2.3rem] font-semibold leading-[1.08]">Everything you need to study abroad, in one place.</h2>
        <ul className="relative z-10 mt-8 space-y-4">
          {POINTS.map((p) => (
            <li key={p.text} className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10">
                <Icon name={p.icon} className="h-[18px] w-[18px]" />
              </span>
              <span className="text-[15px] text-white/85">{p.text}</span>
            </li>
          ))}
        </ul>
        <div className="pointer-events-none absolute -bottom-48 -right-24 w-[400px] opacity-90" aria-hidden="true">
          <Suspense fallback={null}>
            <Globe countries={countries} size={400} onDark interactive={false} start={[40, 18]} />
          </Suspense>
        </div>
      </div>
      <div className="p-6 sm:p-10 lg:p-12">
        <h1 className="text-[2.2rem] font-semibold leading-tight text-slate-900">{title}</h1>
        <p className="mb-7 mt-1.5 text-[15px] text-slate-500">{subtitle}</p>
        {children}
      </div>
    </div>
  );
}

export function GoogleButton({ href }: { href: string }) {
  return (
    <a
      href={href}
      className="flex min-h-[52px] w-full items-center justify-center gap-3 rounded-full border border-slate-300 bg-white text-base font-semibold text-slate-800 transition-colors hover:border-slate-400 hover:bg-slate-50"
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
