import { motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, type Country } from "../api/client";
import { Icon } from "../components/ui/Icon";
import { CardSkeleton } from "../components/ui/Motion";

const COLORS = ["from-indigo-500 to-violet-500", "from-fuchsia-500 to-pink-500", "from-emerald-500 to-teal-500"];
const DOT = ["bg-indigo-500", "bg-fuchsia-500", "bg-emerald-500"];

// The rate changes daily, so the student sets it; we only remember it on this device.
function initialRate() {
  try {
    const v = Number(localStorage.getItem("bb-usd-pkr"));
    return v > 0 ? v : 280;
  } catch {
    return 280;
  }
}

export function ComparePage() {
  const [params, setParams] = useSearchParams();
  const [all, setAll] = useState<Country[] | null>(null);
  const [rate, setRate] = useState(initialRate);
  const selected = (params.get("c") ?? "").split(",").filter(Boolean).slice(0, 3);

  useEffect(() => {
    api.listCountries({}).then((r) => setAll(r.data)).catch(() => setAll([]));
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem("bb-usd-pkr", String(rate));
    } catch {
      /* fine */
    }
  }, [rate]);

  const picked = useMemo(() => selected.map((s) => all?.find((c) => c.slug === s)).filter(Boolean) as Country[], [all, selected]);

  function toggle(slug: string) {
    const next = selected.includes(slug) ? selected.filter((s) => s !== slug) : selected.length >= 3 ? selected : [...selected, slug];
    setParams(next.length ? { c: next.join(",") } : {}, { replace: true });
  }

  const yearly = (c: Country) => ({
    tuition: ((c.tuition_min_usd ?? 0) + (c.tuition_max_usd ?? c.tuition_min_usd ?? 0)) / 2,
    living: (((c.living_cost_monthly_min_usd ?? 0) + (c.living_cost_monthly_max_usd ?? c.living_cost_monthly_min_usd ?? 0)) / 2) * 12,
  });
  const maxTotal = Math.max(1, ...picked.map((c) => yearly(c).tuition + yearly(c).living));
  const fmtUsd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
  const fmtPkr = (n: number) => `Rs ${Math.round((n * rate) / 1000).toLocaleString("en-US")}k`;

  return (
    <div className="space-y-6">
      <header>
        <Link to="/explore" className="text-sm font-semibold text-indigo-700">← Explore</Link>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 md:text-4xl">
          Compare <span className="bb-gradient-text">countries</span>
        </h1>
        <p className="mt-2 text-sm text-slate-600">Pick up to three. Costs are typical yearly estimates from our country guides; always check official sources.</p>
      </header>

      {all === null ? (
        <CardSkeleton lines={2} />
      ) : (
        <div className="flex flex-wrap gap-2">
          {all.map((c) => {
            const i = selected.indexOf(c.slug);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => toggle(c.slug)}
                aria-pressed={i >= 0}
                className={`flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-sm font-semibold transition ${i >= 0 ? "border-transparent bg-slate-900 text-white dark:bg-indigo-600" : "border-slate-300 bg-white text-slate-700 hover:border-indigo-400"}`}
              >
                {i >= 0 && <span className={`h-2.5 w-2.5 rounded-full ${DOT[i]}`} />}
                {c.flag_emoji} {c.name}
              </button>
            );
          })}
        </div>
      )}

      {picked.length < 2 ? (
        <div className="bb-card flex flex-col items-center p-10 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-white shadow-lg">
            <Icon name="scale" className="h-6 w-6" />
          </span>
          <p className="mt-3 font-semibold text-slate-900">Choose at least two countries above</p>
          <p className="text-sm text-slate-500">You'll see yearly costs side by side, in dollars and rupees.</p>
        </div>
      ) : (
        <>
          <section className="bb-card p-5 md:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-slate-900">Estimated cost per year</h2>
              <label className="flex items-center gap-2 text-xs text-slate-500">
                1 USD =
                <input type="number" min={1} max={2000} value={rate} onChange={(e) => setRate(Math.max(1, Number(e.target.value) || 1))} className="h-9 w-20 rounded-lg border border-slate-300 px-2 text-sm text-slate-900" aria-label="Rupees per US dollar" />
                PKR (set today's rate)
              </label>
            </div>
            <div className="mt-6 space-y-6">
              {picked.map((c, i) => {
                const y = yearly(c);
                const total = y.tuition + y.living;
                return (
                  <div key={c.id}>
                    <div className="mb-2 flex items-baseline justify-between gap-3">
                      <p className="font-bold text-slate-900">{c.flag_emoji} {c.name}</p>
                      <p className="text-right">
                        <span className="text-lg font-extrabold text-slate-900">{fmtUsd(total)}</span>
                        <span className="ml-2 text-sm text-slate-500">≈ {fmtPkr(total)}</span>
                      </p>
                    </div>
                    <div className="flex h-5 w-full overflow-hidden rounded-full bg-slate-100">
                      <motion.div className={`h-full bg-gradient-to-r ${COLORS[i]}`} initial={{ width: 0 }} animate={{ width: `${(y.tuition / maxTotal) * 100}%` }} transition={{ duration: 1, delay: i * 0.15, ease: [0.22, 1, 0.36, 1] }} />
                      <motion.div className={`h-full bg-gradient-to-r ${COLORS[i]} opacity-40`} initial={{ width: 0 }} animate={{ width: `${(y.living / maxTotal) * 100}%` }} transition={{ duration: 1, delay: 0.2 + i * 0.15, ease: [0.22, 1, 0.36, 1] }} />
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500">Tuition {fmtUsd(y.tuition)} · Living {fmtUsd(y.living)}</p>
                  </div>
                );
              })}
            </div>
            <p className="mt-5 flex items-center gap-4 text-xs text-slate-500">
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-5 rounded-full bg-slate-500" /> Tuition</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-5 rounded-full bg-slate-500 opacity-40" /> Living costs</span>
            </p>
          </section>

          <section className="bb-card overflow-x-auto p-0">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="p-4 text-xs font-semibold uppercase tracking-wide text-slate-500">&nbsp;</th>
                  {picked.map((c, i) => (
                    <th key={c.id} className="p-4">
                      <span className="flex items-center gap-2 font-bold text-slate-900"><span className={`h-2.5 w-2.5 rounded-full ${DOT[i]}`} />{c.flag_emoji} {c.name}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[
                  ["Tuition", (c: Country) => c.tuition_summary],
                  ["Living costs", (c: Country) => c.living_cost_summary],
                  ["English", (c: Country) => c.english_requirements],
                  ["Part-time work", (c: Country) => c.part_time_work],
                  ["After graduation", (c: Country) => c.post_study_work],
                  ["Visa", (c: Country) => c.visa_summary],
                ].map(([label, get]) => (
                  <tr key={label as string} className="align-top">
                    <th className="w-36 p-4 text-xs font-semibold uppercase tracking-wide text-slate-500">{label as string}</th>
                    {picked.map((c) => (
                      <td key={c.id} className="p-4 text-slate-700">{(get as (c: Country) => string | null)(c) ?? "—"}</td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <th className="p-4" />
                  {picked.map((c) => (
                    <td key={c.id} className="p-4">
                      <Link to={`/countries/${c.slug}`} className="text-sm font-semibold text-indigo-700">Full guide →</Link>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </section>
        </>
      )}
    </div>
  );
}
