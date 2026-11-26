import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, type GuideDetail, type GuideStep, type User } from "../api/client";
import { VerificationBadge } from "../components/VerificationBadge";
import { isAvailable } from "../lib/routes";
import { ProgressBar } from "./GuidesPage";

function StepCard({
  step,
  canTick,
  busy,
  open,
  onToggleOpen,
  onTick,
}: {
  step: GuideStep;
  canTick: boolean;
  busy: boolean;
  open: boolean;
  onToggleOpen: () => void;
  onTick: (done: boolean) => void;
}) {
  const done = Boolean(step.completed);
  const panelId = `step-${step.id}`;
  return (
    <li className={`rounded-2xl border bg-white shadow-sm transition ${done ? "border-emerald-200" : "border-slate-200"}`}>
      <div className="flex items-start gap-3 p-4 md:p-5">
        {canTick ? (
          <button
            type="button"
            onClick={() => onTick(!done)}
            disabled={busy}
            aria-pressed={done}
            aria-label={done ? `Mark step ${step.step_number} as not done` : `Mark step ${step.step_number} as done`}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold transition disabled:opacity-60 ${
              done ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300 bg-white text-slate-500 hover:border-indigo-400"
            }`}
          >
            {done ? "✓" : step.step_number}
          </button>
        ) : (
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-bold text-slate-600" aria-hidden="true">
            {step.step_number}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={onToggleOpen}
            aria-expanded={open}
            aria-controls={panelId}
            className="flex w-full min-h-[44px] items-start justify-between gap-2 text-left"
          >
            <span>
              <span className={`block font-bold ${done ? "text-slate-500 line-through decoration-slate-300" : "text-slate-900"}`}>
                {step.title}
                {step.is_optional && <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 no-underline">Optional</span>}
              </span>
              {step.estimated_time && <span className="mt-0.5 block text-xs text-slate-500">{step.estimated_time}</span>}
            </span>
            <span className="mt-1 text-slate-400" aria-hidden="true">{open ? "▴" : "▾"}</span>
          </button>

          {open && (
            <div id={panelId} className="mt-3 space-y-4 text-sm leading-relaxed text-slate-700">
              <p>{step.summary}</p>
              {step.details && <p className="rounded-xl bg-indigo-50 p-3 text-indigo-900">{step.details}</p>}

              {step.documents.length > 0 && (
                <div>
                  <h4 className="font-semibold text-slate-900">Documents for this step</h4>
                  <ul className="mt-2 space-y-2">
                    {step.documents.map((d) => (
                      <li key={d.id} className="rounded-xl border border-slate-200 p-3">
                        <p className="font-medium text-slate-900">
                          {d.name}
                          {!d.is_mandatory && <span className="ml-2 text-xs font-normal text-slate-500">(if applicable)</span>}
                        </p>
                        {d.description && <p className="mt-0.5 text-xs text-slate-600">{d.description}</p>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {step.official_links && step.official_links.length > 0 && (
                <div>
                  <h4 className="font-semibold text-slate-900">Official links</h4>
                  <ul className="mt-1">
                    {step.official_links.map((l) => (
                      <li key={l.url}>
                        <a href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[40px] items-center font-medium text-indigo-700 underline underline-offset-2">
                          {l.label} ↗
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {isAvailable(step.action_path) && step.linked_label && (
                <Link
                  to={step.action_path}
                  className="inline-flex min-h-[44px] items-center rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  {step.linked_label} →
                </Link>
              )}
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

export function GuideDetailPage({ user }: { user: User | null }) {
  const { slug = "" } = useParams();
  const [guide, setGuide] = useState<GuideDetail | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [error, setError] = useState("");
  const [open, setOpen] = useState<Set<number>>(new Set());
  const [busyStep, setBusyStep] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    api
      .getGuide(slug)
      .then((r) => {
        if (cancelled) return;
        setGuide(r.data);
        setStatus("ready");
        // Open the next step to do, or the first step for visitors.
        const next = r.data.progress?.next_step_number ?? (r.data.progress ? null : 1);
        const step = r.data.steps.find((s) => s.step_number === next);
        setOpen(new Set(step ? [step.id] : []));
        document.title = `${r.data.title} | Beyond Borders`;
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
  }, [slug, user]);

  async function tick(step: GuideStep, completed: boolean) {
    if (!guide) return;
    setBusyStep(step.id);
    // Update the screen straight away; undo if the server says no.
    const before = guide;
    setGuide({ ...guide, steps: guide.steps.map((s) => (s.id === step.id ? { ...s, completed } : s)) });
    try {
      const r = await api.setGuideStep(guide.id, step.id, completed);
      setGuide((g) => (g ? { ...g, progress: r.progress } : g));
    } catch (e) {
      setGuide(before);
      setError((e as Error).message);
    } finally {
      setBusyStep(null);
    }
  }

  async function reset() {
    if (!guide || !window.confirm("Untick every step in this guide?")) return;
    await api.resetGuide(guide.id);
    setGuide({
      ...guide,
      steps: guide.steps.map((s) => ({ ...s, completed: false })),
      progress: guide.progress ? { ...guide.progress, completed: 0, percent: 0, next_step_number: 1 } : null,
    });
  }

  const back = (
    <Link to="/guides" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-indigo-700 hover:underline">
      ← All guides
    </Link>
  );

  if (status === "loading") return <p className="py-10 text-center text-slate-500" aria-live="polite">Loading guide…</p>;
  if (status !== "ready" || !guide) {
    return (
      <div className="space-y-4">
        {back}
        <div className={`rounded-2xl border p-6 text-center ${status === "missing" ? "border-slate-200 bg-white" : "border-red-200 bg-red-50 text-red-700"}`} role={status === "error" ? "alert" : undefined}>
          {status === "missing" ? "We couldn't find that guide." : `Couldn't load this guide: ${error}`}
        </div>
      </div>
    );
  }

  const allOpen = open.size === guide.steps.length;

  return (
    <article className="space-y-5">
      {back}

      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">Application guide</p>
        <h1 className="mt-1 text-2xl font-bold leading-tight text-slate-900 md:text-3xl">
          {guide.country?.flag_emoji && <span className="mr-2" aria-hidden="true">{guide.country.flag_emoji}</span>}
          {guide.title}
        </h1>
        {guide.summary && <p className="mt-2 text-slate-600">{guide.summary}</p>}
        {guide.estimated_timeline && <p className="mt-1 text-sm text-slate-500">Typical timeline: {guide.estimated_timeline}</p>}

        {guide.progress ? (
          <div className="mt-5 rounded-xl bg-slate-50 p-4">
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="font-semibold text-slate-900">
                {guide.progress.completed} of {guide.progress.total} steps done
              </span>
              <span className="font-bold text-indigo-700">{guide.progress.percent}%</span>
            </div>
            <ProgressBar percent={guide.progress.percent} label="Guide progress" />
            {guide.progress.completed > 0 && (
              <button type="button" onClick={reset} className="mt-2 min-h-[40px] text-xs font-semibold text-slate-500 hover:text-red-600">
                Start over
              </button>
            )}
          </div>
        ) : (
          <p className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-sm text-indigo-900">
            <Link to="/login" className="font-semibold underline">Log in</Link> to tick off steps and save your progress.
          </p>
        )}

        <div className="mt-4">
          <VerificationBadge
            status={guide.verification_status}
            needsReview={guide.needs_review}
            lastVerifiedAt={guide.last_verified_at}
            sourceUrl={guide.official_source_url}
            unverifiedText="This guide hasn't been checked against the official sources yet. Rules and deadlines change, so confirm each step on the official links before you act."
          />
        </div>
      </header>

      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setOpen(allOpen ? new Set() : new Set(guide.steps.map((s) => s.id)))}
          className="min-h-[44px] text-sm font-semibold text-indigo-700 hover:underline"
        >
          {allOpen ? "Collapse all steps" : "Expand all steps"}
        </button>
      </div>

      <ol className="space-y-3">
        {guide.steps.map((s) => (
          <StepCard
            key={s.id}
            step={s}
            canTick={Boolean(user)}
            busy={busyStep === s.id}
            open={open.has(s.id)}
            onToggleOpen={() => {
              const next = new Set(open);
              if (next.has(s.id)) next.delete(s.id);
              else next.add(s.id);
              setOpen(next);
            }}
            onTick={(done) => tick(s, done)}
          />
        ))}
      </ol>
    </article>
  );
}
