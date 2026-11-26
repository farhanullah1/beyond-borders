interface VerificationBadgeProps {
  status: string;
  needsReview: boolean;
  lastVerifiedAt: string | null;
  sourceUrl?: string | null;
  compact?: boolean;
  /** Replaces the default "needs rechecking" sentence when the record isn't about figures. */
  unverifiedText?: string;
}

function formatDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

/**
 * Shows how trustworthy a record is: verified (green) or needs rechecking (amber),
 * when it was last checked, and a link to the official source.
 * Reused by every module that shows official information.
 */
export function VerificationBadge({
  status,
  needsReview,
  lastVerifiedAt,
  sourceUrl,
  compact = false,
  unverifiedText,
}: VerificationBadgeProps) {
  const verified = !needsReview && status.toLowerCase().startsWith("verified");
  const tone = verified
    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
    : "bg-amber-50 text-amber-800 border-amber-200";
  const dot = verified ? "bg-emerald-500" : "bg-amber-500";
  const label = verified ? "Verified" : "Needs rechecking";
  const date = formatDate(lastVerifiedAt);

  if (compact) {
    return (
      <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium ${tone}`}>
        <span className={`h-1.5 w-1.5 rounded-full ${dot}`} aria-hidden="true" />
        {label}
      </span>
    );
  }

  return (
    <div className={`rounded-xl border px-4 py-3 text-sm ${tone}`} role="note">
      <div className="flex items-center gap-2 font-semibold">
        <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden="true" />
        {label}
      </div>
      <p className="mt-1 leading-relaxed">
        {verified && date
          ? `Checked against the official source on ${date}.`
          : unverifiedText ??
            "These figures are a planning guide and haven't been confirmed against the official source yet. Always check before you apply or pay anything."}
      </p>
      {sourceUrl && (
        <a
          href={sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-flex min-h-[44px] items-center font-semibold underline underline-offset-2"
        >
          Open official source ↗
        </a>
      )}
    </div>
  );
}
