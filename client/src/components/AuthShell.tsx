import type { ReactNode } from "react";
import { BrandMark } from "./Layout";
import { Icon } from "./ui/Icon";

const POINTS = [
  { icon: "globe" as const, text: "Compare countries on costs, visas and work rights" },
  { icon: "wallet" as const, text: "Find scholarships that fit your grades and subject" },
  { icon: "list" as const, text: "Track every application, deadline and document" },
];

/** A postmark, drawn the way a post office cancels a stamp: rings, place name and wavy lines. */
function Postmark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 120" className={className} fill="none" stroke="currentColor" aria-hidden="true">
      <defs>
        <path id="bb-postmark-ring" d="M60 60m-42 0a42 42 0 1 1 84 0a42 42 0 1 1 -84 0" />
      </defs>
      <circle cx="60" cy="60" r="54" strokeWidth="2.5" />
      <circle cx="60" cy="60" r="34" strokeWidth="1.5" />
      <text fontSize="10.5" fontWeight="700" letterSpacing="2.2" fill="currentColor" stroke="none">
        <textPath href="#bb-postmark-ring">BEYOND BORDERS • STUDY ABROAD •</textPath>
      </text>
      <text x="60" y="64" textAnchor="middle" fontSize="13" fontWeight="700" fill="currentColor" stroke="none">PK</text>
      {[30, 48, 66, 84].map((y) => (
        <path key={y} d={`M124 ${y}c12-8 24 8 36 0s24 8 36 0`} strokeWidth="2.5" strokeLinecap="round" />
      ))}
    </svg>
  );
}

/** A postage stamp with a perforated edge: flag, airport code and city. */
function PostageStamp({ accent, ink, flag, code, city, className = "" }: { accent: string; ink: string; flag: string; code: string; city: string; className?: string }) {
  return (
    <div className={`bb-postage ${className}`}>
      <div className="flex h-full flex-col items-center justify-between px-1.5 py-2" style={{ backgroundColor: accent, color: ink }}>
        <span className="text-[28px] leading-none">{flag}</span>
        <span className="font-display text-xl font-extrabold leading-none">{code}</span>
        <span className="text-[10px] font-medium opacity-85">{city}</span>
      </div>
    </div>
  );
}

// Login / sign-up: an airmail-edged card. On laptops a navy panel sits beside the form.
export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="bb-airmail mx-auto max-w-5xl rounded-2xl p-[6px]">
      <div className="grid overflow-hidden rounded-xl bg-white lg:grid-cols-[0.9fr_1.1fr]">
        <div className="relative hidden overflow-hidden bg-ink-900 p-10 text-white lg:flex lg:flex-col">
          <div className="flex items-center gap-2.5">
            <BrandMark className="h-9 w-9" />
            <span className="font-display text-lg font-bold">Beyond Borders</span>
          </div>
          <h2 className="mt-12 text-[2.1rem] font-bold leading-[1.1]">Everything you need to study abroad, in one place.</h2>
          <ul className="mt-8 space-y-4">
            {POINTS.map((p) => (
              <li key={p.text} className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10">
                  <Icon name={p.icon} className="h-[18px] w-[18px]" />
                </span>
                <span className="text-[15px] text-white/85">{p.text}</span>
              </li>
            ))}
          </ul>
          <div className="relative mt-auto h-40" aria-hidden="true">
            <PostageStamp className="absolute bottom-3 left-0 -rotate-6" accent="#E9A23B" ink="#3B2706" flag="🇩🇪" code="FRA" city="Frankfurt" />
            <PostageStamp className="absolute bottom-8 left-[88px] rotate-[4deg]" accent="#E5533D" ink="#FFFFFF" flag="🇹🇷" code="IST" city="Istanbul" />
            <PostageStamp className="absolute bottom-1 left-[176px] -rotate-2" accent="#2D8CF0" ink="#FFFFFF" flag="🇰🇷" code="ICN" city="Seoul" />
            <Postmark className="absolute -right-3 bottom-10 w-48 -rotate-6 text-white/45" />
          </div>
        </div>
        <div className="p-6 sm:p-10">
          <h1 className="text-[2rem] font-bold leading-tight text-slate-900">{title}</h1>
          <p className="mb-6 mt-1 text-[15px] text-slate-500">{subtitle}</p>
          {children}
        </div>
      </div>
    </div>
  );
}

export function GoogleButton({ href }: { href: string }) {
  return (
    <a
      href={href}
      className="flex min-h-[52px] w-full items-center justify-center gap-3 rounded-lg border border-slate-300 bg-white text-base font-semibold text-slate-800 transition-colors hover:border-slate-400 hover:bg-slate-50"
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
