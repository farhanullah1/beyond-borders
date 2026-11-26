export const MIN_MONTHS = 1;
export const MAX_MONTHS = 24;

/** Months for the funds calculator: whole numbers between 1 and 24, default 12. */
export function parseMonths(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 12;
  return Math.min(MAX_MONTHS, Math.max(MIN_MONTHS, Math.round(n)));
}

export function calculateFunds(guide: { financial_amount_num: number; currency: string }, months: number) {
  const m = parseMonths(months);
  return {
    months: m,
    monthly: guide.financial_amount_num,
    currency: guide.currency,
    // Round to cents to avoid floating-point noise in the total.
    total: Math.round(guide.financial_amount_num * m * 100) / 100,
  };
}

export function splitProviders(raw: string | null): string[] {
  return raw ? raw.split(",").map((p) => p.trim()).filter(Boolean) : [];
}

/** Group checklist items by stage, keeping the order they first appear in. */
export function groupByStage<T extends { stage: string; display_order: number }>(items: T[]) {
  const sorted = [...items].sort((a, b) => a.display_order - b.display_order);
  const groups: { stage: string; items: T[] }[] = [];
  for (const item of sorted) {
    let g = groups.find((x) => x.stage === item.stage);
    if (!g) {
      g = { stage: item.stage, items: [] };
      groups.push(g);
    }
    g.items.push(item);
  }
  return groups;
}

const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export function verificationFields(g: { last_verified_at: Date | null; next_review_date: Date | null }, today = new Date()) {
  const overdue = Boolean(g.next_review_date && g.next_review_date.getTime() < today.getTime());
  return { last_verified_at: iso(g.last_verified_at), next_review_date: iso(g.next_review_date), needs_review: !g.last_verified_at || overdue };
}
