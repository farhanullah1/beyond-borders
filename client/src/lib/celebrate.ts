import confetti from "canvas-confetti";

// A short, tasteful confetti burst. Skipped when the person prefers reduced motion.
export function celebrate() {
  if (typeof window === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const colors = ["#6366f1", "#8b5cf6", "#d946ef", "#06b6d4", "#fbbf24"];
  confetti({ particleCount: 90, spread: 75, startVelocity: 42, origin: { y: 0.7 }, colors, disableForReducedMotion: true });
  window.setTimeout(() => confetti({ particleCount: 50, angle: 60, spread: 60, origin: { x: 0, y: 0.75 }, colors, disableForReducedMotion: true }), 180);
  window.setTimeout(() => confetti({ particleCount: 50, angle: 120, spread: 60, origin: { x: 1, y: 0.75 }, colors, disableForReducedMotion: true }), 300);
}
