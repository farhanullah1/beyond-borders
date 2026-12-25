import { useEffect, useState } from "react";
import { Flag } from "../components/ui/Flag";
import { Link, useParams } from "react-router-dom";
import { api, type University } from "../api/client";
import { UniversityMark } from "./UniversitiesPage";

export function UniversityDetailPage() {
  const { id = "" } = useParams();
  const [uni, setUni] = useState<University | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    api
      .getUniversity(id)
      .then((r) => {
        if (cancelled) return;
        setUni(r.data);
        setStatus("ready");
        document.title = `${r.data.name} | Beyond Borders`;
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
  }, [id]);

  const back = (
    <Link to="/universities" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-indigo-700 hover:underline">
      ← All universities
    </Link>
  );

  if (status === "loading") return <p className="py-10 text-center text-slate-500" aria-live="polite">Loading university…</p>;
  if (status !== "ready" || !uni) {
    return (
      <div className="space-y-4">
        {back}
        <div className={`rounded-xl border p-6 text-center ${status === "missing" ? "border-slate-200 bg-white" : "border-red-200 bg-red-50 text-red-700"}`} role={status === "error" ? "alert" : undefined}>
          {status === "missing" ? "We couldn't find that university." : `Couldn't load this university: ${error}`}
        </div>
      </div>
    );
  }

  const ci = uni.country_info;
  return (
    <article className="space-y-5">
      {back}

      <header className="rounded-xl border border-slate-200 bg-white p-5 md:p-8">
        <div className="flex items-start gap-4">
          <UniversityMark name={uni.name} initials={uni.initials} website={uni.official_website} large />
          <div className="min-w-0">
            <h1 className="text-2xl font-bold leading-tight text-slate-900 md:text-3xl">{uni.name}</h1>
            <p className="mt-1 text-slate-600">
              <Flag emoji={ci?.flag_emoji} className="mr-1" />
              {[uni.city, uni.country].filter(Boolean).join(", ")}
            </p>
          </div>
        </div>

        {uni.official_website && (
          <a
            href={uni.official_website}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-indigo-600 px-6 text-sm font-semibold text-white hover:bg-indigo-700 sm:w-auto"
          >
            Visit official website ↗
          </a>
        )}
        <Link
          to={`/professors?q=${encodeURIComponent(uni.name)}`}
          className="mt-3 ml-0 inline-flex min-h-[48px] w-full items-center justify-center rounded-xl border border-slate-300 px-6 text-sm font-semibold text-slate-800 hover:border-indigo-400 sm:ml-3 sm:w-auto"
        >
          Find professors here
        </Link>
        <p className="mt-3 text-xs text-slate-500">
          Programmes, fees and deadlines change every year. Always confirm them on the university's official website.
        </p>
      </header>

      {ci && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 md:p-6">
          <h2 className="text-lg font-bold text-slate-900">Studying in {ci.name}</h2>
          <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50 p-4">
              <dt className="text-xs text-slate-500">Typical tuition</dt>
              <dd className="mt-1 font-medium text-slate-800">{ci.tuition_summary ?? "—"}</dd>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <dt className="text-xs text-slate-500">Typical living cost</dt>
              <dd className="mt-1 font-medium text-slate-800">{ci.living_cost_summary ?? "—"}</dd>
            </div>
          </dl>
          <p className="mt-2 text-xs text-slate-500">Country-wide figures; this university's own fees may differ.</p>
          <Link
            to={`/countries/${ci.slug}`}
            className="mt-3 inline-flex min-h-[44px] items-center text-sm font-semibold text-indigo-700 hover:underline"
          >
            Full {ci.name} guide: visas, work rights, intakes
          </Link>
        </section>
      )}
    </article>
  );
}
