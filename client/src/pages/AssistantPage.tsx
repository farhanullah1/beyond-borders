import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api, type AssistantSource, type User } from "../api/client";
import { isAvailable } from "../lib/routes";

interface Message {
  role: "user" | "assistant";
  content: string;
  sources?: AssistantSource[];
  usedAi?: boolean;
  error?: boolean;
}

function Sources({ sources }: { sources: AssistantSource[] }) {
  if (sources.length === 0) return null;
  return (
    <div className="mt-3 border-t border-slate-200 pt-2">
      <p className="text-xs font-semibold text-slate-500">From Beyond Borders</p>
      <ul className="mt-1 flex flex-wrap gap-1.5">
        {sources.map((s) => (
          <li key={s.link}>
            {isAvailable(s.link) ? (
              <Link to={s.link} className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:border-indigo-400">
                {s.title.length > 48 ? `${s.title.slice(0, 46)}…` : s.title}
                {!s.verified && <span className="text-amber-600" title="Not yet verified">•</span>}
              </Link>
            ) : (
              <span className="inline-flex min-h-[36px] items-center rounded-full border border-slate-200 px-3 text-xs text-slate-600">{s.title}</span>
            )}
          </li>
        ))}
      </ul>
      {sources.some((s) => !s.verified) && (
        <p className="mt-1 text-[11px] text-slate-500">
          <span className="text-amber-600">•</span> not yet verified against the official source, so check it before you rely on it.
        </p>
      )}
    </div>
  );
}

export function AssistantPage({ user }: { user: User | null }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [available, setAvailable] = useState(true);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api
      .getAssistantInfo()
      .then((r) => {
        setAvailable(r.available);
        setSuggestions(r.suggestions);
      })
      .catch(() => setAvailable(false));
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy]);

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    const history = messages.filter((m) => !m.error).map(({ role, content }) => ({ role, content })).slice(-6);
    setMessages((m) => [...m, { role: "user", content: q }]);
    setInput("");
    setBusy(true);
    try {
      const r = await api.askAssistant(q, history);
      setMessages((m) => [...m, { role: "assistant", content: r.answer, sources: r.sources, usedAi: r.used_ai }]);
    } catch (e) {
      setMessages((m) => [...m, { role: "assistant", content: (e as Error).message, error: true }]);
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void ask(input);
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Study-abroad assistant</h1>
        <p className="mt-2 text-sm text-slate-600">Ask about countries, scholarships, visas and applications. Answers come from Beyond Borders' own guides, with links.</p>
        <Link to="/login" className="mt-5 inline-flex min-h-[48px] items-center rounded-xl bg-indigo-600 px-6 text-sm font-semibold text-white">Log in to ask a question</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col">
      <header className="mb-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">AI Assistant</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900 md:text-3xl">Ask about studying abroad</h1>
        <p className="mt-1 text-sm text-slate-600">
          Answers are based on Beyond Borders' guides and your profile, with links to check. It can't guarantee admission or a visa.
        </p>
      </header>

      {!available && (
        <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          The assistant isn't switched on yet. You can still browse <Link to="/countries" className="font-semibold underline">Countries</Link>,{" "}
          <Link to="/scholarships" className="font-semibold underline">Scholarships</Link> and <Link to="/visa" className="font-semibold underline">Visa</Link>.
        </p>
      )}

      <section aria-label="Conversation" aria-live="polite" className="space-y-3 pb-4">
        {messages.length === 0 && available && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-semibold text-slate-900">Try asking:</p>
            <ul className="mt-3 space-y-2">
              {suggestions.map((s) => (
                <li key={s}>
                  <button type="button" onClick={() => ask(s)} className="min-h-[44px] w-full rounded-xl border border-slate-200 px-4 py-2 text-left text-sm text-slate-700 hover:border-indigo-300 hover:bg-indigo-50">
                    {s}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm sm:max-w-[80%] ${
                m.role === "user"
                  ? "bg-indigo-600 text-white"
                  : m.error
                    ? "border border-red-200 bg-red-50 text-red-800"
                    : "border border-slate-200 bg-white text-slate-800"
              }`}
            >
              <p className="whitespace-pre-line break-words">{m.content}</p>
              {m.role === "assistant" && m.sources && <Sources sources={m.sources} />}
            </div>
          </div>
        ))}

        {busy && (
          <div className="flex justify-start">
            <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-500 shadow-sm">Looking that up…</div>
          </div>
        )}
        <div ref={endRef} />
      </section>

      <form onSubmit={onSubmit} className="sticky bottom-16 z-20 flex gap-2 border-t border-slate-200 bg-slate-50/95 py-3 backdrop-blur lg:bottom-0">
        <label htmlFor="ask" className="sr-only">Your question</label>
        <input
          id="ask"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={1000}
          disabled={!available}
          placeholder="Ask about a country, scholarship or visa"
          className="min-h-[48px] min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-4 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:opacity-60"
        />
        <button type="submit" disabled={busy || !input.trim() || !available} className="min-h-[48px] rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
          Ask
        </button>
      </form>
    </div>
  );
}
