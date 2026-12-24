import { useEffect, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { api, type Country } from "../api/client";
import { Icon } from "../components/ui/Icon";
import { ORIGIN, airportFor } from "../lib/travel";
import { VerificationBadge } from "../components/VerificationBadge";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 md:p-6">
      <h2 className="text-lg font-bold text-slate-900">{title}</h2>
      <div className="mt-3 space-y-3 text-sm leading-relaxed text-slate-700">{children}</div>
    </section>
  );
}

function Fact({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div>
      <h3 className="font-semibold text-slate-900">{label}</h3>
      <p className="mt-1">{value}</p>
    </div>
  );
}

export function CountryDetailPage() {
  const { slug = "" } = useParams();
  const [country, setCountry] = useState<Country | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    api
      .getCountry(slug)
      .then((res) => {
        if (cancelled) return;
        setCountry(res.data);
        setStatus("ready");
        document.title = `${res.data.name} | Beyond Borders`;
      })
      .catch((e: Error) => {
        if (cancelled) return;
        if (e.message.toLowerCase().includes("not found")) setStatus("missing");
        else {
          setError(e.message);
          setStatus("error");
        }
      });
    return () => {
      cancelled = true;
      document.title = "Beyond Borders";
    };
  }, [slug]);

  const back = (
    <Link to="/explore" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-indigo-700 hover:underline">
      ← All destinations
    </Link>
  );

  if (status === "loading") {
    return <p className="py-10 text-center text-slate-500" aria-live="polite">Loading country…</p>;
  }
  if (status === "missing") {
    return (
      <div className="space-y-4">
        {back}
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
          <p className="font-semibold text-slate-900">We couldn't find that country.</p>
        </div>
      </div>
    );
  }
  if (status === "error" || !country) {
    return (
      <div className="space-y-4">
        {back}
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">
          Couldn't load this country: {error}
        </div>
      </div>
    );
  }

  const c = country;
  const air = airportFor(c.code, c.name);
  return (
    <article className="space-y-5">
      {back}

      <header className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_18px_40px_-28px_rgba(15,39,66,0.55)]">
        <div
          className="relative overflow-hidden px-5 pb-7 pt-5 md:px-8 md:pb-9 md:pt-6"
          style={{ background: `linear-gradient(120deg, ${air.accent} 0%, color-mix(in srgb, ${air.accent} 62%, #0F2742) 100%)`, color: air.ink }}
        >
          <div className="flex items-center justify-between text-xs font-medium opacity-80">
            <span>Boarding pass</span>
            <span>Beyond Borders</span>
          </div>
          <div className="mt-4 flex items-center gap-3 sm:gap-5" aria-label={`From ${ORIGIN.city} to ${air.city}`}>
            <span>
              <span className="font-display block text-[2.4rem] font-extrabold leading-none sm:text-5xl">{ORIGIN.code}</span>
              <span className="block text-xs opacity-80">{ORIGIN.city}</span>
            </span>
            <span className="flex flex-1 items-center gap-2 opacity-80" aria-hidden="true">
              <span className="h-0 flex-1 border-t-2 border-dotted border-current" />
              <Icon name="plane" className="h-6 w-6" />
              <span className="h-0 flex-1 border-t-2 border-dotted border-current" />
            </span>
            <span className="text-right">
              <span className="font-display block text-[2.4rem] font-extrabold leading-none sm:text-5xl">{air.code}</span>
              <span className="block text-xs opacity-80">{air.city}</span>
            </span>
          </div>
          <h1 className="mt-6 text-[2rem] font-extrabold leading-tight md:text-[2.9rem]">
            <span className="mr-2" aria-hidden="true">{c.flag_emoji}</span>
            {c.name}
          </h1>
          {c.tagline && <p className="mt-2 max-w-3xl text-[15px] opacity-90 md:text-lg">{c.tagline}</p>}
        </div>
        <div className="bb-ticket-cut" aria-hidden="true" />
        <div className="p-5 md:p-8">
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <dt className="text-xs font-medium text-slate-500">Tuition</dt>
            <dd className="mt-1 font-semibold text-slate-900">{c.tuition_summary ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Living cost</dt>
            <dd className="mt-1 font-semibold text-slate-900">{c.living_cost_summary ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Main intake</dt>
            <dd className="mt-1 font-semibold text-slate-900">{c.intakes?.[0] ? `${c.intakes[0].name}${c.intakes[0].study_start ? ` (${c.intakes[0].study_start})` : ""}` : "—"}</dd>
          </div>
        </dl>

        <Link
          to={`/universities?country=${encodeURIComponent(c.name)}`}
          className="mt-6 inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-ink-900 px-6 text-sm font-semibold text-white hover:bg-avion-700 dark:bg-avion-600 sm:w-auto"
        >
          See {c.universities_count} {c.universities_count === 1 ? "university" : "universities"} in {c.name}
        </Link>
        <Link
          to={`/guides/${c.slug}`}
          className="mt-3 inline-flex min-h-[48px] w-full items-center justify-center rounded-xl border border-slate-300 px-6 text-sm font-semibold text-slate-800 hover:border-indigo-400 sm:ml-3 sm:w-auto"
        >
          Step-by-step guide for {c.name}
        </Link>
        <Link
          to={`/visa/${c.code.toLowerCase()}`}
          className="mt-3 inline-flex min-h-[48px] w-full items-center justify-center rounded-xl border border-slate-300 px-6 text-sm font-semibold text-slate-800 hover:border-indigo-400 sm:ml-3 sm:w-auto"
        >
          Visa guide
        </Link>

        <div className="mt-5">
          <VerificationBadge
            status={c.verification_status}
            needsReview={c.needs_review}
            lastVerifiedAt={c.last_verified_at}
            sourceUrl={c.official_source_url}
          />
        </div>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {c.overview && (
            <Section title="Overview">
              <p>{c.overview}</p>
            </Section>
          )}

          <Section title="Education system">
            {c.education_system && <p>{c.education_system}</p>}
            {c.degree_programs && c.degree_programs.length > 0 && (
              <ul className="flex flex-wrap gap-2" aria-label="Degree types">
                {c.degree_programs.map((d) => (
                  <li key={d} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">{d}</li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Costs">
            <Fact label="Tuition" value={c.tuition_notes} />
            <Fact label="Living cost" value={c.living_cost_summary} />
            <p className="text-xs text-slate-500">US dollar figures are approximate conversions for comparison only.</p>
          </Section>

          <Section title="Language requirements">
            <Fact label="Language of study" value={c.language_requirements} />
            <Fact label="English tests" value={c.english_requirements} />
          </Section>

          <Section title="Work and visa">
            <Fact label="Working while studying" value={c.part_time_work} />
            <Fact label="After you graduate" value={c.post_study_work} />
            <Fact label="Student visa" value={c.visa_summary} />
            {c.visa_portal_url && (
              <a
                href={c.visa_portal_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center font-semibold text-indigo-700 underline underline-offset-2"
              >
                Official visa portal ↗
              </a>
            )}
          </Section>
        </div>

        <aside className="space-y-5">
          {c.intakes.length > 0 && (
            <Section title="Intakes">
              <ol className="space-y-4">
                {c.intakes.map((i) => (
                  <li key={i.id} className="rounded-xl border border-slate-200 p-4">
                    <p className="font-semibold text-slate-900">{i.name}</p>
                    {i.study_start && <p className="text-xs text-slate-500">Starts: {i.study_start}</p>}
                    {i.application_window && <p className="mt-2">Apply: {i.application_window}</p>}
                    {i.applies_to && <p className="mt-1 text-xs text-slate-500">For: {i.applies_to}</p>}
                    {i.notes && <p className="mt-2 text-xs text-slate-600">{i.notes}</p>}
                  </li>
                ))}
              </ol>
              <p className="text-xs text-slate-500">Typical windows only. Each university sets its own deadlines.</p>
            </Section>
          )}

          {(c.scholarship_summary || (c.scholarship_highlights?.length ?? 0) > 0) && (
            <Section title="Scholarships">
              {c.scholarship_summary && <p>{c.scholarship_summary}</p>}
              <ul className="space-y-3">
                {c.scholarship_highlights?.map((s) => (
                  <li key={s.name} className="rounded-xl bg-slate-50 p-3">
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-indigo-700 underline underline-offset-2"
                    >
                      {s.name} ↗
                    </a>
                    <p className="mt-1 text-xs text-slate-600">{s.summary}</p>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </aside>
      </div>
    </article>
  );
}
