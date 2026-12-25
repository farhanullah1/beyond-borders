import "flag-icons/css/flag-icons.min.css";

/** A country flag as a small picture. Windows can't draw flag emoji (it shows letters like
 *  "FR"), so the emoji's two letters are turned into a flag image. Anything that isn't a flag
 *  emoji (a globe for "Europe", say) is shown as it is. */
export function Flag({ emoji, className = "" }: { emoji?: string | null; className?: string }) {
  if (!emoji) return null;
  const points = [...emoji].map((ch) => ch.codePointAt(0) ?? 0);
  const letters = points.length === 2 && points.every((p) => p >= 0x1f1e6 && p <= 0x1f1ff)
    ? points.map((p) => String.fromCharCode(p - 0x1f1e6 + 97)).join("")
    : null;
  if (!letters) return <span className={className} aria-hidden="true">{emoji}</span>;
  return <span className={`fi fi-${letters} rounded-[3px] shadow-[0_0_0_1px_rgba(14,26,51,0.08)] ${className}`} aria-hidden="true" />;
}
