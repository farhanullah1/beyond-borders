import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, type AssistantSource, type User } from "../api/client";
import { PageHeader, SectionHeading } from "../components/ui/Heading";
import { Icon } from "../components/ui/Icon";
import { isAvailable } from "../lib/routes";

interface Message {
  role: "user" | "assistant";
  content: string;
  sources?: AssistantSource[];
  webSources?: { title: string; url: string }[];
  usedAi?: boolean;
  usedWeb?: boolean;
  searchWidget?: string | null;
  error?: boolean;
}

/** Google asks apps to show its search suggestions with answers that used Google Search.
 * The HTML comes from Google, so it's shown in a sandbox: no scripts, links open in a new tab. */
function SearchSuggestions({ html }: { html: string }) {
  return (
    <iframe
      title="Google search suggestions"
      sandbox="allow-popups allow-popups-to-escape-sandbox"
      srcDoc={`<!doctype html><html><head><base target="_blank"><meta name="referrer" content="no-referrer"></head><body style="margin:0">${html}</body></html>`}
      className="mt-2 h-[64px] w-full rounded-md border-0 bg-transparent"
    />
  );
}

const siteName = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

/** Web pages the AI used for this answer. They open in a new tab. */
function WebSources({ pages }: { pages: { title: string; url: string }[] }) {
  if (pages.length === 0) return null;
  return (
    <div className="mt-3 border-t border-slate-200 pt-2">
      <p className="text-xs font-medium text-slate-500">Checked on the web</p>
      <ul className="mt-1 space-y-1">
        {pages.map((p) => {
          // Gemini links go through Google's redirect; its title is the site's name.
          const viaGoogle = siteName(p.url).endsWith("vertexaisearch.cloud.google.com");
          const site = viaGoogle ? p.title : siteName(p.url);
          const label = viaGoogle ? "found with Google Search" : p.title;
          return (
            <li key={p.url}>
              <a
                href={p.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex min-h-[34px] max-w-full items-center gap-2 rounded-md px-1 text-xs text-slate-700 hover:bg-sky-50"
              >
                <span className="shrink-0 rounded bg-sky-100 px-1.5 py-0.5 font-semibold text-sky-800 dark:bg-sky-900/40 dark:text-sky-200">{site}</span>
                <span className="truncate group-hover:underline">{label.length > 70 ? `${label.slice(0, 68)}…` : label}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Turns the assistant's light Markdown (paragraphs, "- " lists, numbered lists, **bold**) into
 * elements. Nothing is parsed as HTML, so text from the model can never inject markup. */
function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? <strong key={i} className="font-semibold text-slate-900">{part.slice(2, -2)}</strong> : part
  );
}

export function RichText({ text }: { text: string }) {
  const blocks: JSX.Element[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => {
    if (!list) return;
    const Tag = list.ordered ? "ol" : "ul";
    blocks.push(
      <Tag key={blocks.length} className={`my-2 space-y-1 pl-5 ${list.ordered ? "list-decimal" : "list-disc"} marker:text-slate-400`}>
        {list.items.map((item, i) => <li key={i}>{inline(item)}</li>)}
      </Tag>
    );
    list = null;
  };
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    const bullet = /^[-*•]\s+(.*)$/.exec(line);
    const numbered = /^\d+[.)]\s+(.*)$/.exec(line);
    if (bullet || numbered) {
      const ordered = Boolean(numbered);
      if (list && list.ordered !== ordered) flush();
      if (!list) list = { ordered, items: [] };
      list.items.push((bullet ?? numbered)![1]);
      continue;
    }
    flush();
    if (line) blocks.push(<p key={blocks.length} className="my-1.5">{inline(line)}</p>);
  }
  flush();
  return <div className="break-words [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">{blocks}</div>;
}

function Sources({ sources }: { sources: AssistantSource[] }) {
  if (sources.length === 0) return null;
  return (
    <div className="mt-3 border-t border-slate-200 pt-2">
      <p className="text-xs font-medium text-slate-500">Pages used for this answer</p>
      <ul className="mt-1 flex flex-wrap gap-1.5">
        {sources.map((s) => (
          <li key={s.link}>
            {isAvailable(s.link) ? (
              <Link to={s.link} className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:border-indigo-400">
                {s.title.length > 48 ? `${s.title.slice(0, 46)}…` : s.title}
                {!s.verified && <span className="text-amber-600" title="Not yet verified">•</span>}
              </Link>
            ) : (
              <span className="inline-flex min-h-[34px] items-center rounded-md border border-slate-200 px-2.5 text-xs text-slate-600">{s.title}</span>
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

/** Each suggested question in the colour of the section it belongs to (funding gold, visa coral...). */
function topicTone(q: string): { bg: string; icon: "wallet" | "shield" | "briefcase" | "chat" } {
  const t = q.toLowerCase();
  if (/scholarship|funded|funding/.test(t)) return { bg: "bg-gold-400 text-ink-950", icon: "wallet" };
  if (/visa|bank|blocked account|money/.test(t)) return { bg: "bg-stamp-600 text-white", icon: "shield" };
  if (/work|job|graduat/.test(t)) return { bg: "bg-pine-600 text-white", icon: "briefcase" };
  return { bg: "bg-avion-600 text-white", icon: "chat" };
}

export function AssistantPage({ user }: { user: User | null }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [available, setAvailable] = useState(true);
  const [mode, setMode] = useState<"ai" | "records" | "off">("records");
  const [web, setWeb] = useState(false);
  const [provider, setProvider] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const [params, setParams] = useSearchParams();
  const asked = useRef(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    api
      .getAssistantInfo()
      .then((r) => {
        setAvailable(r.available);
        setMode(r.mode === "ai" ? "ai" : r.available ? "records" : "off");
        setWeb(Boolean(r.web));
        setProvider(r.provider ?? null);
        setSuggestions(r.suggestions);
      })
      .catch(() => setAvailable(false))
      .finally(() => setReady(true));
  }, []);

  // A question passed in the link (from the homepage or the dashboard) is asked straight away.
  useEffect(() => {
    const q = params.get("q");
    if (!q || !user || !ready || !available || asked.current) return;
    asked.current = true;
    const next = new URLSearchParams(params);
    next.delete("q");
    setParams(next, { replace: true });
    void ask(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, user, ready, available]);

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
      setMessages((m) => [
        ...m,
        {
          role: "assistant",
          content: r.answer,
          sources: r.sources,
          webSources: r.web_sources ?? [],
          usedAi: r.used_ai,
          usedWeb: r.used_web,
          searchWidget: r.search_widget ?? null,
        },
      ]);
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
      <div className="mx-auto max-w-3xl">
        <PageHeader
          tone="blue"
          icon="chat"
          title="Ask about studying abroad"
          actions={
            <Link to="/login" className="bb-btn bb-btn-primary">
              Sign in to ask a question
            </Link>
          }
        >
          <p>Ask about countries, scholarships, visas and applications. Answers come from Beyond Borders' own records, with links to the official pages so you can check.</p>
        </PageHeader>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col">
      <PageHeader tone="blue" icon="chat" title="Ask about studying abroad" className="mb-6">
        <p>
          {mode === "ai" && web
            ? "Answers start from your profile and the scholarships open on Beyond Borders. The AI also checks the web for newer dates and rules, and lists every page it used."
            : mode === "ai"
              ? "Answers are written by AI from your profile, your scholarship matches and Beyond Borders' guides, with the pages it used listed underneath."
              : "Answers come straight from your scholarship matches and Beyond Borders' guides, with the pages they come from listed underneath."}{" "}
          Nothing here can guarantee admission, a scholarship or a visa.
        </p>
      </PageHeader>

      {!available && (
        <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          The assistant isn't switched on yet. You can still browse <Link to="/explore" className="font-semibold underline">Explore</Link>,{" "}
          <Link to="/scholarships" className="font-semibold underline">Scholarships</Link> and <Link to="/visa" className="font-semibold underline">Visa</Link>.
        </p>
      )}

      <section aria-label="Conversation" aria-live="polite" className="space-y-3 pb-4">
        {messages.length === 0 && available && (
          <div className="space-y-4">
            <SectionHeading tone="gold" icon="sparkle" as="h2" title="Questions other students ask" sub="Tap one to ask it, or write your own below." />
            <ul className="grid gap-2.5 sm:grid-cols-2">
              {suggestions.map((s) => {
                const tone = topicTone(s);
                return (
                  <li key={s}>
                    <button
                      type="button"
                      onClick={() => ask(s)}
                      className="flex min-h-[60px] w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-left text-sm font-semibold text-slate-800 transition-[border-color,transform] hover:-translate-y-px hover:border-avion-400"
                    >
                      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone.bg}`}>
                        <Icon name={tone.icon} className="h-[18px] w-[18px]" />
                      </span>
                      {s}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[92%] px-4 py-3 text-[15px] leading-relaxed sm:max-w-[82%] ${
                m.role === "user"
                  ? "rounded-2xl rounded-br-md bg-avion-600 font-semibold text-white"
                  : m.error
                    ? "rounded-2xl rounded-bl-md border border-red-200 bg-red-50 text-red-800"
                    : "rounded-2xl rounded-bl-md bg-[#F2F6FD] text-slate-800 dark:bg-[#132242]"
              }`}
            >
              {m.role === "assistant" && !m.error ? <RichText text={m.content} /> : <p className="whitespace-pre-line break-words">{m.content}</p>}
              {m.role === "assistant" && !m.error && (
                <p className="mt-2 text-[11px] text-slate-400">
                  {m.usedWeb
                    ? `Written by ${provider ? provider.split(" (")[0] : "AI"} from Beyond Borders and the web pages below`
                    : m.usedAi
                      ? "Written by AI from the pages below"
                      : "Taken straight from the pages below"}
                </p>
              )}
              {m.role === "assistant" && m.sources && <Sources sources={m.sources} />}
              {m.role === "assistant" && m.webSources && <WebSources pages={m.webSources} />}
              {m.role === "assistant" && m.searchWidget && <SearchSuggestions html={m.searchWidget} />}
            </div>
          </div>
        ))}

        {busy && (
          <div className="flex justify-start">
            <div className="flex items-center gap-2 rounded-2xl rounded-bl-md bg-[#F2F6FD] px-4 py-3 text-sm text-slate-500 dark:bg-[#132242]" role="status">
              <span className="flex gap-1" aria-hidden="true">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.2s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.1s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" />
              </span>
              {web ? "Checking your matches and the web" : "Looking that up"}
            </div>
          </div>
        )}
        <div ref={endRef} />
      </section>

      <form onSubmit={onSubmit} className="sticky bottom-16 z-20 -mx-4 flex gap-2 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur dark:bg-[#0B1630]/95 lg:bottom-0">
        <label htmlFor="ask" className="sr-only">Your question</label>
        <input
          id="ask"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={1000}
          disabled={!available}
          placeholder="Ask about a country, scholarship or visa"
          className="min-h-[52px] min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-4 text-[15px] focus:border-avion-500 focus:outline-none focus:ring-4 focus:ring-avion-100 disabled:opacity-60"
        />
        <button type="submit" disabled={busy || !input.trim() || !available} className="bb-btn bb-btn-primary !min-h-[52px] px-6">
          <Icon name="arrow" className="h-4 w-4" strokeWidth={2.4} /> Ask
        </button>
      </form>
    </div>
  );
}
