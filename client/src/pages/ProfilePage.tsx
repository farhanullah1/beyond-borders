import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api, type Application, type FilesResponse, type StudentProfile, type TrackerMetrics, type User } from "../api/client";
import { Icon } from "../components/ui/Icon";
import { CardSkeleton, CountUp, DaysLeft, ProgressRing } from "../components/ui/Motion";
import { useToast } from "../components/ui/Toast";
import { celebrate } from "../lib/celebrate";
import { initials } from "../lib/user";

interface ProfilePageProps {
  user: User;
  onCompletionChange: (percent: number) => void;
  onLogout: () => void;
}

type Section = "profile" | "applications" | "documents";
const SECTIONS: { key: Section; label: string; icon: "user" | "list" | "file" }[] = [
  { key: "profile", label: "Profile", icon: "user" },
  { key: "applications", label: "My Applications", icon: "list" },
  { key: "documents", label: "Documents", icon: "file" },
];

export function ProfilePage({ user, onCompletionChange, onLogout }: ProfilePageProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const fromHash = (location.hash.replace("#", "") as Section) || "profile";
  const [section, setSection] = useState<Section>(SECTIONS.some((s) => s.key === fromHash) ? fromHash : "profile");
  const [completion, setCompletion] = useState<number | null>(null);
  useEffect(() => {
    api.getProfile().then((r) => setCompletion(r.completion_percent)).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (new URLSearchParams(location.search).get("welcome") === "1") {
      celebrate();
      toast({ title: `Welcome to Beyond Borders! 🎉`, body: "Add a few details below to unlock your matches.", tone: "success" });
      navigate({ search: "" }, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const h = location.hash.replace("#", "") as Section;
    if (SECTIONS.some((s) => s.key === h)) setSection(h);
  }, [location.hash]);

  function choose(s: Section) {
    setSection(s);
    navigate({ hash: s === "profile" ? "" : s }, { replace: true });
  }

  async function logout() {
    await api.logout().catch(() => undefined);
    onLogout();
    toast({ title: "Logged out", body: "See you soon!", tone: "success" });
    navigate("/login");
  }

  return (
    <div className="space-y-6">
      {/* Identity card */}
      <section className="bb-card relative overflow-hidden p-6 md:p-8">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-r from-indigo-500/15 via-violet-500/15 to-fuchsia-500/15" aria-hidden="true" />
        <div className="relative flex flex-col items-center gap-5 text-center sm:flex-row sm:text-left">
          <motion.span
            initial={{ scale: 0.6, rotate: -10, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 260, damping: 18 }}
            className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 text-3xl font-black text-white shadow-2xl shadow-indigo-500/30 ring-4 ring-white"
          >
            {initials(user.full_name)}
          </motion.span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-2xl font-extrabold tracking-tight text-slate-900 md:text-3xl">{user.full_name}</h1>
            <p className="truncate text-sm text-slate-500">{user.email}</p>
            <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-bold capitalize text-indigo-700">
              <Icon name="cap" className="h-3.5 w-3.5" /> {user.role ?? "student"}
            </span>
          </div>
          <div className="flex items-center gap-4">
            {completion !== null && <ProgressRing value={completion} size={84} stroke={8} sublabel="profile" />}
            <button type="button" onClick={logout} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-red-600 hover:bg-red-50">
              <Icon name="logout" className="h-4 w-4" /> Log out
            </button>
          </div>
        </div>
      </section>

      {/* Section switcher */}
      <div className="sticky top-[72px] z-20 -mx-1">
        <div className="bb-glass mx-auto flex max-w-xl gap-1 rounded-2xl border border-slate-200/70 p-1.5 shadow-lg shadow-slate-900/5" role="tablist" aria-label="Profile sections">
          {SECTIONS.map((s) => (
            <button
              key={s.key}
              type="button"
              role="tab"
              aria-selected={section === s.key}
              onClick={() => choose(s.key)}
              className={`relative flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-semibold transition ${section === s.key ? "text-white" : "text-slate-600 hover:text-slate-900"}`}
            >
              {section === s.key && <motion.span layoutId="profile-tab" className="absolute inset-0 -z-10 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 shadow-md" transition={{ type: "spring", stiffness: 500, damping: 36 }} />}
              <Icon name={s.icon} className="h-4 w-4" />
              <span className="truncate">{s.label}</span>
            </button>
          ))}
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={section} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.22 }}>
          {section === "profile" && (
            <ProfileSection
              onCompletion={(p, celebrateNow) => {
                setCompletion(p);
                onCompletionChange(p);
                if (celebrateNow) {
                  celebrate();
                  toast({ title: "Profile complete! 🎉", body: "Your matches are now as accurate as they can be.", tone: "success" });
                }
              }}
            />
          )}
          {section === "applications" && <ApplicationsSection />}
          {section === "documents" && <DocumentsSection />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/* ------------------------------------------------------------------ Profile: view / edit */

const FIELDS: { key: keyof StudentProfile; label: string; placeholder?: string; type?: "number" | "select"; options?: string[]; step?: string }[] = [
  { key: "nationality", label: "Nationality", placeholder: "e.g. Pakistan" },
  { key: "current_country", label: "Current country", placeholder: "e.g. Pakistan" },
  { key: "current_degree", label: "Current degree", placeholder: "e.g. Bachelor's" },
  { key: "previous_qualification", label: "Previous qualification", placeholder: "e.g. BS Computer Science" },
  { key: "field_of_study", label: "Field of study", placeholder: "e.g. Computer Science" },
  { key: "graduation_year", label: "Graduation year", placeholder: "e.g. 2025", type: "number" },
  { key: "score_value", label: "CGPA / score", placeholder: "e.g. 3.65", type: "number", step: "0.01" },
  { key: "english_test", label: "English test", type: "select", options: ["None", "IELTS", "TOEFL", "PTE", "Duolingo"] },
  { key: "preferred_destination", label: "Preferred destination", placeholder: "e.g. Germany" },
  { key: "budget_amount", label: "Annual budget", placeholder: "e.g. 12000", type: "number" },
];

function ProfileSection({ onCompletion }: { onCompletion: (p: number, celebrateNow: boolean) => void }) {
  const [form, setForm] = useState<Partial<StudentProfile> | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  const lastPct = useRef(0);

  useEffect(() => {
    api
      .getProfile()
      .then((res) => {
        setForm(res.profile);
        lastPct.current = res.completion_percent;
        onCompletion(res.completion_percent, false);
        if (res.completion_percent < 100) setEditing(true);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Couldn't load your profile."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const num = (v: unknown) => (v !== null && v !== undefined && String(v) !== "" ? Number(v) : null);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api.updateProfile({
        nationality: form.nationality || "Pakistan",
        current_country: form.current_country || null,
        current_degree: form.current_degree || null,
        previous_qualification: form.previous_qualification || null,
        score_type: form.score_type || "cgpa",
        score_scale: Number(form.score_scale || 4.0),
        score_value: num(form.score_value),
        field_of_study: form.field_of_study || null,
        graduation_year: num(form.graduation_year),
        english_test: form.english_test || "None",
        english_score: num(form.english_score),
        preferred_destination: form.preferred_destination || null,
        budget_amount: num(form.budget_amount),
        budget_currency: form.budget_currency || "USD",
      });
      setForm(res.profile);
      const reached = res.completion_percent === 100 && lastPct.current < 100;
      lastPct.current = res.completion_percent;
      onCompletion(res.completion_percent, reached);
      if (!reached) toast({ title: "Profile saved", tone: "success" });
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save your profile.");
    } finally {
      setSaving(false);
    }
  }

  if (!form) return error ? <ErrorNote text={error} /> : <CardSkeleton lines={6} />;

  const display = (k: keyof StudentProfile) => {
    const v = form[k];
    if (v === null || v === undefined || v === "" || (k === "english_test" && v === "None")) return null;
    if (k === "budget_amount") return `${Number(v).toLocaleString()} ${form.budget_currency ?? "USD"} / year`;
    if (k === "english_test" && form.english_score) return `${v} · ${form.english_score}`;
    return String(v);
  };

  return (
    <section className="bb-card p-6 md:p-8">
      <div className="mb-5 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Academic & preferences</h2>
          <p className="text-sm text-slate-500">Used for scholarship matches and suggestions. Only you can see it.</p>
        </div>
        {!editing && (
          <button type="button" onClick={() => setEditing(true)} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-sm font-semibold text-white shadow-lg shadow-indigo-500/20">
            View / Edit Profile
          </button>
        )}
      </div>
      {error && <ErrorNote text={error} />}

      {!editing ? (
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {FIELDS.map((f, i) => {
            const v = display(f.key);
            return (
              <motion.div key={f.key} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }} className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{f.label}</dt>
                <dd className={`mt-1 font-semibold ${v ? "text-slate-900" : "text-slate-400"}`}>{v ?? "Not added yet"}</dd>
              </motion.div>
            );
          })}
        </dl>
      ) : (
        <form onSubmit={save} className="space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {FIELDS.map((f) => (
              <div key={f.key}>
                <label htmlFor={`pf-${f.key}`} className="mb-1 block text-sm font-medium text-slate-700">
                  {f.label}
                  {f.key === "budget_amount" && ` (${form.budget_currency ?? "USD"})`}
                </label>
                {f.type === "select" ? (
                  <select
                    id={`pf-${f.key}`}
                    value={String(form[f.key] ?? "None")}
                    onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                    className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 text-base focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-200"
                  >
                    {f.options!.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    id={`pf-${f.key}`}
                    type={f.type === "number" ? "number" : "text"}
                    step={f.step}
                    inputMode={f.type === "number" ? "decimal" : undefined}
                    value={(form[f.key] as string | number | null | undefined) ?? ""}
                    onChange={(e) => setForm({ ...form, [f.key]: f.type === "number" ? (e.target.value === "" ? null : Number(e.target.value)) : e.target.value })}
                    placeholder={f.placeholder}
                    className="min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-200"
                  />
                )}
              </div>
            ))}
            {form.english_test && form.english_test !== "None" && (
              <div>
                <label htmlFor="pf-english_score" className="mb-1 block text-sm font-medium text-slate-700">{form.english_test} score</label>
                <input
                  id="pf-english_score"
                  type="number"
                  step="0.5"
                  inputMode="decimal"
                  value={form.english_score ?? ""}
                  onChange={(e) => setForm({ ...form, english_score: e.target.value === "" ? null : Number(e.target.value) })}
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-200"
                />
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={saving} className="min-h-[48px] rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-8 text-base font-semibold text-white shadow-lg shadow-indigo-500/25 disabled:opacity-60">
              {saving ? "Saving…" : "Save profile"}
            </button>
            <button type="button" onClick={() => setEditing(false)} className="min-h-[48px] rounded-xl border border-slate-300 px-6 text-base font-semibold text-slate-700">
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ My Applications */

function ApplicationsSection() {
  const [data, setData] = useState<{ metrics: TrackerMetrics; data: Application[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api.getTracker().then((r) => setData({ metrics: r.metrics, data: r.data })).catch((e: Error) => setError(e.message));
  }, []);

  if (error) return <ErrorNote text={error} />;
  if (!data) return <CardSkeleton lines={4} />;

  const tiles = [
    { label: "Total", value: data.metrics.total, tone: "from-indigo-500 to-violet-500" },
    { label: "In progress", value: data.metrics.in_progress, tone: "from-sky-500 to-cyan-500" },
    { label: "Submitted", value: data.metrics.submitted, tone: "from-amber-500 to-orange-500" },
    { label: "Accepted", value: data.metrics.accepted, tone: "from-emerald-500 to-teal-500" },
  ];

  return (
    <section className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="bb-card p-4">
            <span className={`inline-block h-1.5 w-10 rounded-full bg-gradient-to-r ${t.tone}`} />
            <p className="mt-3 text-3xl font-extrabold text-slate-900">
              <CountUp to={t.value} />
            </p>
            <p className="text-xs font-medium text-slate-500">{t.label}</p>
          </div>
        ))}
      </div>
      <div className="bb-card p-5 md:p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Deadlines, documents & progress</h2>
          <Link to="/tracker" className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-indigo-50 px-3 text-sm font-semibold text-indigo-700">
            Open Tracker <Icon name="arrow" className="h-4 w-4" />
          </Link>
        </div>
        {data.data.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center">
            <p className="text-sm text-slate-600">No applications yet.</p>
            <Link to="/tracker" className="mt-2 inline-block text-sm font-semibold text-indigo-700 hover:underline">Add your first university →</Link>
          </div>
        ) : (
          <ul className="space-y-3">
            {data.data.map((a, i) => {
              const total = a.checklist.length || 1;
              const pct = Math.round((a.checklist_done / total) * 100);
              return (
                <motion.li key={a.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
                  <Link to="/tracker" className="bb-lift block rounded-2xl border border-slate-100 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900">{a.university_name}</p>
                        <p className="truncate text-xs text-slate-500">{a.program_name} · {a.degree_level}{a.country ? ` · ${a.country}` : ""}</p>
                      </div>
                      <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{a.status}</span>
                    </div>
                    <div className="mt-3 flex items-center gap-3">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <motion.div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-fuchsia-500" initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.9, delay: 0.1 + i * 0.05 }} />
                      </div>
                      <span className="w-24 text-right text-xs font-medium text-slate-500">{a.checklist_done}/{a.checklist.length} documents</span>
                      {a.days_left != null && a.urgency !== "done" && <DaysLeft days={a.days_left} />}
                    </div>
                  </Link>
                </motion.li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ Documents (uploads) */

const fmtSize = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);

function DocumentsSection() {
  const [state, setState] = useState<FilesResponse | null>(null);
  const [category, setCategory] = useState("Transcript");
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const toast = useToast();

  const load = useCallback(() => {
    api.listFiles().then(setState).catch((e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  async function upload(files: FileList | null) {
    if (!files || files.length === 0 || !state) return;
    setError(null);
    setBusy(true);
    try {
      for (const f of Array.from(files)) {
        if (f.size > state.limits.max_file_bytes) throw new Error(`"${f.name}" is bigger than 5 MB.`);
        await api.uploadFile(f, category);
      }
      toast({ title: files.length > 1 ? `${files.length} files uploaded` : "File uploaded", body: `Saved under ${category}.`, tone: "success" });
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function remove(id: number, name: string) {
    if (!window.confirm(`Delete "${name}"? This can't be undone.`)) return;
    try {
      await api.deleteFile(id);
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!state) return error ? <ErrorNote text={error} /> : <CardSkeleton lines={4} />;
  const usedPct = Math.round((state.limits.used_files / state.limits.max_files) * 100);

  return (
    <section className="space-y-4">
      <div className="bb-card p-5 md:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label htmlFor="doc-category" className="mb-1 block text-sm font-medium text-slate-700">What are you uploading?</label>
            <select id="doc-category" value={category} onChange={(e) => setCategory(e.target.value)} className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 text-base">
              {state.categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <Link to="/documents" className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            <Icon name="book" className="h-4 w-4" /> Writing help (SOP, CV…)
          </Link>
        </div>

        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            void upload(e.dataTransfer.files);
          }}
          className={`mt-4 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition ${
            drag ? "scale-[1.01] border-indigo-500 bg-indigo-50" : "border-slate-300 hover:border-indigo-400 hover:bg-slate-50"
          }`}
        >
          <input ref={input} type="file" accept="application/pdf,image/jpeg,image/png" multiple className="sr-only" onChange={(e) => void upload(e.target.files)} disabled={busy} />
          <motion.span animate={busy ? { y: [0, -6, 0] } : {}} transition={{ repeat: Infinity, duration: 1 }} className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-white shadow-lg shadow-indigo-500/30">
            <Icon name="upload" className="h-6 w-6" />
          </motion.span>
          <p className="mt-3 font-semibold text-slate-900">{busy ? "Uploading…" : "Tap to choose files, or drag them here"}</p>
          <p className="mt-1 text-xs text-slate-500">PDF, JPG or PNG · up to 5 MB each · only you can see them</p>
        </label>
        {error && <div className="mt-3"><ErrorNote text={error} /></div>}

        <div className="mt-4 flex items-center gap-3 text-xs text-slate-500">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-indigo-500" style={{ width: `${usedPct}%` }} />
          </div>
          {state.limits.used_files} of {state.limits.max_files} files · {fmtSize(state.limits.used_bytes)}
        </div>
      </div>

      {state.data.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          <AnimatePresence>
            {state.data.map((f) => (
              <motion.li key={f.id} layout initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="bb-card flex min-w-0 items-center gap-2 p-3 sm:gap-3 sm:p-4">
                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xs font-black text-white ${f.mime_type === "application/pdf" ? "bg-gradient-to-br from-red-500 to-rose-500" : "bg-gradient-to-br from-sky-500 to-indigo-500"}`}>
                  {f.mime_type === "application/pdf" ? "PDF" : f.mime_type === "image/png" ? "PNG" : "JPG"}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-slate-900">{f.original_name}</p>
                  <p className="text-xs text-slate-500">{f.category} · {fmtSize(f.size_bytes)} · {new Date(f.created_at).toLocaleDateString()}</p>
                </div>
                <a href={api.fileUrl(f.id, true)} target="_blank" rel="noopener noreferrer" className="flex h-10 w-9 shrink-0 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100" aria-label={`Open ${f.original_name}`}>
                  <Icon name="arrow" className="h-[18px] w-[18px]" />
                </a>
                <a href={api.fileUrl(f.id)} className="flex h-10 w-9 shrink-0 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100" aria-label={`Download ${f.original_name}`}>
                  <Icon name="download" className="h-[18px] w-[18px]" />
                </a>
                <button type="button" onClick={() => remove(f.id, f.original_name)} className="flex h-10 w-9 shrink-0 items-center justify-center rounded-xl text-red-600 hover:bg-red-50" aria-label={`Delete ${f.original_name}`}>
                  <Icon name="trash" className="h-[18px] w-[18px]" />
                </button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </section>
  );
}

function ErrorNote({ text }: { text: string }) {
  return <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{text}</p>;
}
