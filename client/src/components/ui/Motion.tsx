import { animate, motion, useInView, useMotionValue, useTransform } from "framer-motion";
import { useEffect, useRef, type ReactNode } from "react";

// Animated circular score, e.g. "82% match". Colour follows the score.
export function ProgressRing({ value, size = 64, stroke = 7, label, sublabel }: { value: number; size?: number; stroke?: number; label?: string; sublabel?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const ref = useRef<SVGSVGElement>(null);
  const inView = useInView(ref, { once: true });
  const progress = useMotionValue(0);
  const dash = useTransform(progress, (p) => c - (p / 100) * c);
  const id = `ring-${v}-${size}`;
  useEffect(() => {
    if (!inView) return;
    const controls = animate(progress, v, { duration: 1.1, ease: [0.22, 1, 0.36, 1] });
    return () => controls.stop();
  }, [inView, v, progress]);
  const colors = v >= 75 ? ["#10b981", "#06b6d4"] : v >= 45 ? ["#6366f1", "#d946ef"] : ["#f59e0b", "#ef4444"];
  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }} role="img" aria-label={`${v}%${label ? ` ${label}` : ""}`}>
      <svg ref={ref} width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={colors[0]} />
            <stop offset="1" stopColor={colors[1]} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-slate-200 dark:stroke-slate-700" />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`url(#${id})`} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} style={{ strokeDashoffset: dash }} />
      </svg>
      <span className="absolute text-center leading-none">
        <span className="block font-extrabold text-slate-900" style={{ fontSize: size * 0.26 }}>
          <CountUp to={v} />%
        </span>
        {sublabel && <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-wide text-slate-500">{sublabel}</span>}
      </span>
    </div>
  );
}

export function CountUp({ to, duration = 1 }: { to: number; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  useEffect(() => {
    if (!inView || !ref.current) return;
    const node = ref.current;
    const controls = animate(0, to, { duration, ease: [0.22, 1, 0.36, 1], onUpdate: (n) => (node.textContent = Math.round(n).toLocaleString()) });
    return () => controls.stop();
  }, [inView, to, duration]);
  return <span ref={ref}>0</span>;
}

// Children slide up one after another as they appear.
export function Stagger({ children, className, delay = 0.06 }: { children: ReactNode; className?: string; delay?: number }) {
  return (
    <motion.div className={className} initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: delay } } }}>
      {children}
    </motion.div>
  );
}

export function StaggerItem({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div className={`min-w-0 ${className ?? ""}`} variants={{ hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] } } }}>
      {children}
    </motion.div>
  );
}

export function Skeleton({ className = "h-4 w-full" }: { className?: string }) {
  return <div className={`bb-skeleton ${className}`} aria-hidden="true" />;
}

export function CardSkeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="bb-card space-y-3 p-5" aria-label="Loading" role="status">
      <Skeleton className="h-5 w-2/5" />
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} className={`h-3.5 ${i % 2 ? "w-4/5" : "w-full"}`} />
      ))}
    </div>
  );
}

// "12 days left" with colour by urgency.
export function DaysLeft({ days, prefix = "" }: { days: number | null; prefix?: string }) {
  if (days == null) return null;
  const tone = days < 0 ? "bg-slate-100 text-slate-600" : days <= 7 ? "bg-red-50 text-red-700" : days <= 30 ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-800";
  const text = days < 0 ? "Passed" : days === 0 ? "Today" : days === 1 ? "Tomorrow" : `${days} days`;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${tone}`}>
      {days >= 0 && days <= 7 && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" aria-hidden="true" />}
      {prefix}
      {text}
    </span>
  );
}
