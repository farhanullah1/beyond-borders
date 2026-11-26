import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, type User, type VisaGuide, type VisaItem, type VisaSummary } from "../api/client";
import { VerificationBadge } from "../components/VerificationBadge";

function money(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-GB", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString("en-GB")}`;
  }
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
      <h2 className="text-lg font-bold text-slate-900">{title}</h2>
      <div className="mt-3 space-y-3 text-sm leading-relaxed text-slate-700">{children}</div>
    </section>
  );
}

function FundsCalculator({ guide }: { guide: VisaGuide }) {
  const [months, setMonths] = useState(12);
  const total = Math.round(guide.financial_amount_num * months * 100) / 100;
  return (
    <section className="rounded-2xl border border-indigo-200 bg-indigo-50 p-5 md:p-6" aria-labelledby="calc-title">
      <h2 id="calc-title" className="text-lg font-bold text-indigo-950">Proof of funds calculator</h2>
      <p className="mt-1 text-sm text-indigo-900">{guide.financial_type}</p>

      <label htmlFor="months" className="mt-4 flex items-center justify-between text-sm font-medium text-indigo-950">
        <span>How many months?</span>
        <span className="rounded-full bg-white px-3 py-1 font-bold">{months}</span>
      </label>
      <input
        id="months"
        type="range"
        min={1}
        max={24}
        value={months}
        onChange={(e) => setMonths(Number(e.target.value))}
        className="mt-2 h-11 w-full cursor-pointer accent-indigo-600"
      />

      <div className="mt-3 grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-white p-4">
          <p className="text-xs text-slate-500">Per month</p>
          <p className="text-lg font-bold text-slate-900">{money(guide.financial_amount_num, guide.currency)}</p>
        </div>
        <div className="rounded-xl bg-white p-4">
          <p className="text-xs text-slate-500">Total for {months} {months === 1 ? "month" : "months"}</p>
          <p className="text-lg font-bold text-indigo-700" aria-live="polite">{money(total, guide.currency)}</p>
        </div>
      </div>

      {guide.approved_providers.length > 0 && (
        <p className="mt-3 text-sm text-indigo-900">
          Providers mentioned: {guide.approved_providers.join(", ")}. Check the embassy's current list before paying any provider.
        </p>
      )}
      <p className="mt-2 text-xs text-indigo-800">
        Estimate only, based on the monthly figure above. The embassy's official amount is what counts.
      </p>
    </section>
  );
}

function ChecklistItemRow({ item, canTick, onTick }: { item: VisaItem; canTick: boolean; onTick: (done: boolean) => void }) {
  const done = Boolean(item.completed);
  const body = (
    <span className="min-w-0">
      <span className={`block font-medium ${done ? "text-slate-500 line-through" : "text-slate-900"}`}>
        {item.title}
        {!item.is_mandatory && <span className="ml-2 text-xs font-normal text-slate-500 no-underline">(if applicable)</span>}
      </span>
      <span className="mt-0.5 block text-xs text-slate-600">{item.description}</span>
    </span>
  );
  return (
    <li className="rounded-xl border border-slate-200 p-3">
      {canTick ? (
        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" checked={done} onChange={() => onTick(!done)} className="mt-0.5 h-5 w-5 shrink-0 rounded border-slate-300 text-indigo-600" />
          {body}
        </label>
      ) : (
        body
      )}
      {item.official_form_url && (
        <a href={item.official_form_url} target="_blank" rel="noopener noreferrer" className="ml-8 mt-1 inline-flex min-h-[36px] items-center text-xs font-semibold text-indigo-700 underline">
          Official form ↗
        </a>
      )}
    </li>
  );
}

export function VisaPage({ user }: { user: User | null }) {
  const { country } = useParams();
  const navigate = useNavigate();
  const [list, setList] = useState<VisaSummary[]>([]);
  const [guide, setGuide] = useState<VisaGuide | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .listVisaGuides()
      .then((r) => {
        setList(r.data);
        if (!country && r.data[0]) navigate(`/visa/${r.data[0].country_code.toLowerCase()}`, { replace: true });
      })
      .catch((e: Error) => setError(e.message));
  }, [country, navigate]);

  useEffect(() => {
    if (!country) return;
    let cancelled = false;
    setLoading(true);
    api
      .getVisaGuide(country)
      .then((r) => {
        if (cancelled) return;
        setGuide(r.data);
        setError("");
        document.title = `${r.data.country} student visa | Beyond Borders`;
      })
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
      document.title = "Beyond Borders";
    };
  }, [country, user]);

  async function tick(item: VisaItem, completed: boolean) {
    if (!guide) return;
    const before = guide;
    const update = (g: VisaGuide) => ({
      ...g,
      stages: g.stages.map((s) => ({ ...s, items: s.items.map((i) => (i.id === item.id ? { ...i, completed } : i)) })),
    });
    setGuide(update(guide));
    try {
      const r = await api.setVisaItem(item.id, completed);
      setGuide((g) => (g ? { ...g, progress: r.progress } : g));
    } catch (e) {
      setGuide(before);
      setError((e as Error).message);
    }
  }

  const pct = guide?.progress && guide.progress.total ? Math.round((guide.progress.completed / guide.progress.total) * 100) : 0;

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">Visa & Pre-Departure</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900 md:text-3xl">Get your student visa sorted</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-600 md:text-base">
          What each country asks for, how much money you need to show, and a checklist from application to arrival.
        </p>
      </header>

      <nav aria-label="Countries" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {list.map((g) => {
          const active = country?.toLowerCase() === g.country_code.toLowerCase();
          return (
            <Link
              key={g.country_code}
              to={`/visa/${g.country_code.toLowerCase()}`}
              aria-current={active ? "page" : undefined}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold ${
                active ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-indigo-400"
              }`}
            >
              <span aria-hidden="true">{g.flag_emoji}</span>
              {g.country}
            </Link>
          );
        })}
      </nav>

      {error && <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}
      {loading && !guide && <p className="text-sm text-slate-500" aria-live="polite">Loading visa guide…</p>}

      {guide && (
        <div className={`space-y-5 transition-opacity ${loading ? "opacity-60" : ""}`}>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-8">
            <h2 className="text-xl font-bold text-slate-900 md:text-2xl">
              <span className="mr-2" aria-hidden="true">{guide.flag_emoji}</span>
              {guide.visa_title}
            </h2>
            <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-slate-50 p-4">
                <dt className="text-xs text-slate-500">Money to show</dt>
                <dd className="mt-1 font-semibold text-slate-900">{guide.financial_amount_formatted}</dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-4">
                <dt className="text-xs text-slate-500">Typical processing time</dt>
                <dd className="mt-1 font-semibold text-slate-900">{guide.processing_time}</dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-4">
                <dt className="text-xs text-slate-500">Where to apply</dt>
                <dd className="mt-1 font-semibold text-slate-900">{guide.embassy_name}</dd>
              </div>
            </dl>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <a href={guide.embassy_portal_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-indigo-600 px-6 text-sm font-semibold text-white hover:bg-indigo-700">
                Official visa portal ↗
              </a>
            </div>
            {guide.appointment_system && <p className="mt-3 text-sm text-slate-600">Appointments: {guide.appointment_system}</p>}
            <div className="mt-4">
              <VerificationBadge
                status={guide.verification_status}
                needsReview={guide.needs_review}
                lastVerifiedAt={guide.last_verified_at}
                sourceUrl={guide.official_source_url}
                unverifiedText="Visa rules and amounts change. This guide hasn't been checked against the official source yet, so confirm every requirement with the embassy before you apply or pay."
              />
            </div>
          </section>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <div className="space-y-5 lg:col-span-2">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6" aria-labelledby="checklist-title">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <h2 id="checklist-title" className="text-lg font-bold text-slate-900">Your visa checklist</h2>
                  {guide.progress && (
                    <span className="text-sm font-semibold text-indigo-700">
                      {guide.progress.completed} of {guide.progress.total} done
                    </span>
                  )}
                </div>
                {guide.progress ? (
                  <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Visa checklist progress">
                    <div className="h-full rounded-full bg-indigo-600 transition-all" style={{ width: `${pct}%` }} />
                  </div>
                ) : (
                  <p className="mt-2 rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-sm text-indigo-900">
                    <Link to="/login" className="font-semibold underline">Log in</Link> to tick items off. Your progress is saved to your account, so it's there on any device.
                  </p>
                )}
                <div className="mt-4 space-y-5">
                  {guide.stages.map((s, i) => (
                    <div key={s.stage}>
                      <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-500">
                        {i + 1}. {s.stage}
                      </h3>
                      <ul className="space-y-2">
                        {s.items.map((item) => (
                          <ChecklistItemRow key={item.id} item={item} canTick={Boolean(user)} onTick={(d) => tick(item, d)} />
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>

              <Card title="Money and health insurance">
                <p>{guide.financial_details}</p>
                <p>{guide.health_insurance}</p>
              </Card>
              <Card title="After you arrive">
                <p className="whitespace-pre-line">{guide.arrival_procedures}</p>
              </Card>
            </div>

            <aside className="order-first space-y-5 lg:order-none">
              <FundsCalculator guide={guide} />
              <Card title="Work rights">
                <div>
                  <h3 className="font-semibold text-slate-900">While studying</h3>
                  <p>{guide.part_time_work}</p>
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900">After graduating</h3>
                  <p>{guide.post_study_work}</p>
                </div>
              </Card>
            </aside>
          </div>
        </div>
      )}
    </div>
  );
}
