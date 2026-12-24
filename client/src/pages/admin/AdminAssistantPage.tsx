import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { api, type AdminAssistantInfo, type User } from "../../api/client";
import { AdminShell, ErrorBox, timeAgo } from "./AdminShell";

const GROQ_KEYS = "https://console.groq.com/keys";

/** Admin page for the study-abroad assistant: whether an AI model writes answers, and the key it uses. */
export function AdminAssistantPage({ user }: { user: User }) {
  const [info, setInfo] = useState<AdminAssistantInfo | null>(null);
  const [provider, setProvider] = useState("groq");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState<"" | "save" | "remove">("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const poll = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async (waitForStart = 0) => {
    try {
      const d = await api.adminAssistant();
      setInfo(d);
      setError("");
      if (poll.current) clearTimeout(poll.current);
      // After a key change the assistant restarts; look again until it answers (about 10 seconds).
      if (waitForStart > 0 && (!d.health.running || (!d.health.ai_enabled && d.saved))) {
        poll.current = setTimeout(() => void load(waitForStart - 1), 3000);
      }
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void load();
    return () => {
      if (poll.current) clearTimeout(poll.current);
    };
  }, [load]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy("save");
    setError("");
    setNotice("");
    try {
      const r = await api.adminSaveAiKey(provider, key.trim());
      setKey("");
      setNotice(
        `${r.test.message} ${r.restarted ? "The assistant is restarting with it; this takes a few seconds." : "Restart the assistant on this computer to use it."}`
      );
      await load(8);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function remove() {
    if (!window.confirm("Remove the saved AI key? The assistant will go back to answering from the records only.")) return;
    setBusy("remove");
    setError("");
    setNotice("");
    try {
      await api.adminRemoveAiKey();
      setNotice("Key removed.");
      await load(4);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  const h = info?.health;
  const state = !info ? "loading" : !h?.running ? "starting" : h.ai_enabled ? (h.last_error ? "error" : "ai") : "basic";
  const chosen = info?.providers.find((p) => p.key === provider);

  return (
    <AdminShell role={user.role} title="AI assistant" subtitle="Connect an AI model so the assistant can answer any question in full.">
      {error && <ErrorBox message={error} />}

      <section
        aria-labelledby="h-status"
        className={`rounded-2xl border p-5 ${
          state === "ai" ? "border-pine-200 bg-pine-50" : state === "error" ? "border-gold-200 bg-gold-50" : state === "basic" ? "border-avion-200 bg-avion-50" : "border-slate-200 bg-white"
        }`}
      >
        <h2 id="h-status" className="text-lg font-semibold text-slate-900">
          {state === "ai" && "Full AI answers are on"}
          {state === "basic" && "Basic answers only"}
          {state === "error" && "The AI key isn't working"}
          {state === "starting" && "The assistant is starting"}
          {state === "loading" && "Checking the assistant…"}
        </h2>
        <p className="mt-1 text-sm text-slate-700">
          {state === "ai" && (
            <>
              Answers are written by {h?.provider}
              {h?.model ? ` (${h.model})` : ""} from Beyond Borders' records and each student's matches
              {h?.web_search ? ", and it checks the web for newer dates and rules." : "."}
            </>
          )}
          {state === "basic" &&
            "The assistant answers common questions (costs, visas, work rights, intakes, scholarships) straight from Beyond Borders' records. Connect a free Gemini key below and it answers any question in full, checks the web and finds new scholarships automatically."}
          {state === "error" && `${h?.provider} is connected, but its last call failed: ${h?.last_error}. Students still get answers from the records. Check the key or its limits.`}
          {state === "starting" && "It usually answers within a few seconds of a restart or a deploy. This page checks again by itself."}
        </p>
        {info && (
          <p className="mt-3 text-sm text-slate-700">
            {info.saved ? (
              <>
                Using the {info.saved.label} key ending <span className="font-mono font-semibold">…{info.saved.last4}</span>, saved{" "}
                {timeAgo(info.saved.saved_at)}
                {info.saved.saved_by ? ` by ${info.saved.saved_by}` : ""}.{" "}
                <button type="button" onClick={remove} disabled={busy !== ""} className="font-semibold text-stamp-700 underline underline-offset-2 hover:text-stamp-800 disabled:opacity-50">
                  {busy === "remove" ? "Removing…" : "Remove key"}
                </button>
              </>
            ) : info.environment ? (
              <>
                Using the {info.environment.label} key set on Render, ending <span className="font-mono font-semibold">…{info.environment.last4}</span>. A key saved here
                replaces it.
              </>
            ) : (
              "No AI key is connected yet."
            )}
          </p>
        )}
      </section>

      {notice && (
        <p role="status" className="rounded-xl border border-pine-200 bg-pine-50 p-3 text-sm text-pine-800">
          {notice}
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
        <form onSubmit={save} className="rounded-2xl border border-slate-200 bg-white p-5" aria-labelledby="h-connect">
          <h2 id="h-connect" className="text-lg font-semibold text-slate-900">{info?.saved ? "Replace the key" : "Connect a key"}</h2>
          <label htmlFor="ai-provider" className="mt-4 block text-sm font-medium text-slate-800">AI service</label>
          <select
            id="ai-provider"
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            className="mt-1 min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3 text-[15px] focus:border-avion-500 focus:outline-none focus:ring-4 focus:ring-avion-100"
          >
            {(info?.providers ?? [{ key: "gemini", label: "Gemini (Google)", hint: "starts with AQ. (older keys: AIza)", free: true }]).map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
                {p.key === "groq" ? " (free, recommended)" : p.key === "gemini" ? " (free tier not on every account)" : p.free ? " (free tier)" : ""}
              </option>
            ))}
          </select>
          <label htmlFor="ai-key" className="mt-4 block text-sm font-medium text-slate-800">API key</label>
          <input
            id="ai-key"
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder={chosen ? `Paste the key (it ${chosen.hint})` : "Paste the key"}
            className="mt-1 min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3 font-mono text-[15px] focus:border-avion-500 focus:outline-none focus:ring-4 focus:ring-avion-100"
          />
          <p className="mt-2 text-xs text-slate-500">
            The key is checked with {chosen?.label ?? "the AI service"}, then stored encrypted. Nobody can read it back from this page; only its last four
            characters are shown.
          </p>
          <button
            type="submit"
            disabled={busy !== "" || key.trim().length < 20}
            className="mt-4 inline-flex min-h-[48px] items-center rounded-full bg-avion-600 px-6 text-sm font-semibold text-white hover:bg-avion-700 disabled:opacity-50"
          >
            {busy === "save" ? "Checking the key…" : "Save and test"}
          </button>
          {info && !info.managed && (
            <p className="mt-3 text-xs text-slate-500">The assistant runs separately on this computer, so restart it after saving.</p>
          )}
        </form>

        <section aria-labelledby="h-free" className="rounded-2xl border border-gold-200 bg-gold-50 p-5">
          <h2 id="h-free" className="text-lg font-semibold text-slate-900">Get a free Groq key in two minutes</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-800 marker:font-semibold marker:text-gold-700">
            <li>
              Open{" "}
              <a href={GROQ_KEYS} target="_blank" rel="noopener noreferrer" className="font-semibold text-avion-700 underline underline-offset-2">
                GroqCloud
              </a>{" "}
              and sign in with Google or GitHub.
            </li>
            <li>Choose <span className="font-semibold">Create API Key</span>, give it a name and tick the human check.</li>
            <li>Copy the key (it starts with <span className="font-mono">gsk_</span>). Groq shows it only once.</li>
            <li>Choose <span className="font-semibold">Groq</span>, paste the key on the left and choose <span className="font-semibold">Save and test</span>.</li>
          </ol>
          <p className="mt-3 text-xs text-slate-600">
            Groq's free plan has per-minute and daily limits. If they run out, students still get answers from the records until the limit resets. Gemini needs billing on some Google accounts (university accounts included).
          </p>
        </section>
      </div>
    </AdminShell>
  );
}
