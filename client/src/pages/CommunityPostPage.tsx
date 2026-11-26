import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { api, type CommunityFilters, type CommunityPost, type User } from "../api/client";
import { AuthorTag, timeAgo } from "./CommunityPage";

function ReportButton({ kind, id, reasons }: { kind: "post" | "reply"; id: number; reasons: CommunityFilters["report_reasons"] }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [done, setDone] = useState("");
  const [error, setError] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const r = await api.reportContent({ target_type: kind, target_id: id, reason, details: details || undefined });
      setDone(r.auto_hidden ? "Thanks. This has been hidden while a moderator reviews it." : "Thanks. A moderator will review it.");
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (done) return <p className="text-xs text-emerald-700" role="status">{done}</p>;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="min-h-[40px] text-xs font-medium text-slate-500 hover:text-red-600">
        Report
      </button>
    );
  }
  return (
    <form onSubmit={submit} className="mt-2 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <label htmlFor={`r-${kind}-${id}`} className="block text-xs font-medium text-slate-700">What's wrong?</label>
      <select id={`r-${kind}-${id}`} value={reason} onChange={(e) => setReason(e.target.value)} required className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-2 text-sm">
        <option value="" disabled>Choose a reason</option>
        {reasons.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
      </select>
      <textarea value={details} onChange={(e) => setDetails(e.target.value)} maxLength={1000} rows={2} placeholder="Anything else a moderator should know (optional)" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
      {error && <p className="text-xs text-red-600" role="alert">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" className="min-h-[40px] rounded-lg bg-red-600 px-3 text-xs font-semibold text-white">Send report</button>
        <button type="button" onClick={() => setOpen(false)} className="min-h-[40px] rounded-lg px-3 text-xs font-semibold text-slate-600">Cancel</button>
      </div>
    </form>
  );
}

export function CommunityPostPage({ user }: { user: User | null }) {
  const { id = "" } = useParams();
  const [post, setPost] = useState<CommunityPost | null>(null);
  const [reasons, setReasons] = useState<CommunityFilters["report_reasons"]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [error, setError] = useState("");
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await api.getPost(id);
      setPost(r.data);
      setStatus("ready");
      document.title = `${r.data.title} | Beyond Borders`;
    } catch (e) {
      const msg = (e as Error).message;
      if (msg.toLowerCase().includes("not found")) setStatus("missing");
      else {
        setError(msg);
        setStatus("error");
      }
    }
  }, [id]);

  useEffect(() => {
    void load();
    api.getCommunityFilters().then((f) => setReasons(f.report_reasons)).catch(() => undefined);
    return () => {
      document.title = "Beyond Borders";
    };
  }, [load, user]);

  async function sendReply(e: FormEvent) {
    e.preventDefault();
    if (!post) return;
    setSending(true);
    setNotice("");
    setError("");
    try {
      const r = await api.replyToPost(post.id, reply);
      setReply("");
      setNotice(r.message);
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(false);
    }
  }

  async function helpful() {
    if (!post) return;
    try {
      const r = await api.toggleHelpful(post.id);
      setPost({ ...post, marked_helpful: r.helpful, helpful_count: r.helpful_count });
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const back = (
    <Link to="/community" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-indigo-700 hover:underline">
      ← All discussions
    </Link>
  );

  if (status === "loading") return <p className="py-10 text-center text-slate-500" aria-live="polite">Loading discussion…</p>;
  if (status !== "ready" || !post) {
    return (
      <div className="space-y-4">
        {back}
        <div className={`rounded-2xl border p-6 text-center ${status === "missing" ? "border-slate-200 bg-white" : "border-red-200 bg-red-50 text-red-700"}`}>
          {status === "missing" ? "This discussion isn't available. It may be under review or removed." : `Couldn't load it: ${error}`}
        </div>
      </div>
    );
  }

  return (
    <article className="space-y-5">
      {back}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-8">
        {post.status_note && <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" role="status">{post.status_note}</p>}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className={`rounded-full px-2.5 py-1 font-semibold ${post.category === "Scam Alerts" ? "bg-red-50 text-red-700" : "bg-slate-100 text-slate-700"}`}>{post.category}</span>
          {post.country && <span className="text-slate-500">{post.country}</span>}
          {post.university && <Link to={`/universities/${post.university.id}`} className="text-indigo-700 underline">{post.university.name}</Link>}
        </div>
        <h1 className="mt-3 text-2xl font-bold leading-tight text-slate-900 md:text-3xl">{post.title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
          <AuthorTag name={post.author_name} team={post.is_team} />
          <span>{timeAgo(post.created_at)}</span>
        </div>
        <div className="mt-4 whitespace-pre-line break-words text-[15px] leading-relaxed text-slate-800">{post.body}</div>

        <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
          {user && !post.is_own && post.status === "approved" ? (
            <button
              type="button"
              onClick={helpful}
              aria-pressed={post.marked_helpful}
              className={`min-h-[44px] rounded-xl border px-4 text-sm font-semibold ${post.marked_helpful ? "border-indigo-600 bg-indigo-50 text-indigo-700" : "border-slate-300 text-slate-700 hover:border-indigo-400"}`}
            >
              👍 Helpful · {post.helpful_count}
            </button>
          ) : (
            <span className="text-sm text-slate-500">{post.helpful_count} found this helpful</span>
          )}
          {user && !post.is_own && post.status === "approved" && <ReportButton kind="post" id={post.id} reasons={reasons} />}
        </div>
        {post.is_moderator && post.risk_flags && (
          <p className="mt-3 rounded-lg bg-slate-100 p-2 text-xs text-slate-700">Moderator view, screening flags: {post.risk_flags.join(", ")}</p>
        )}
      </section>

      <section aria-labelledby="replies-title" className="space-y-3">
        <h2 id="replies-title" className="text-lg font-bold text-slate-900">
          {post.replies.length} {post.replies.length === 1 ? "reply" : "replies"}
        </h2>
        {post.replies.map((r) => (
          <div key={r.id} className={`rounded-2xl border bg-white p-4 shadow-sm ${r.status === "approved" ? "border-slate-200" : "border-amber-200"}`}>
            {r.status_note && <p className="mb-2 text-xs font-medium text-amber-800">{r.status_note}</p>}
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <AuthorTag name={r.author_name} team={r.is_team} />
              <span>{timeAgo(r.created_at)}</span>
            </div>
            <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-slate-800">{r.body}</p>
            {user && !r.is_own && r.status === "approved" && <ReportButton kind="reply" id={r.id} reasons={reasons} />}
          </div>
        ))}

        {notice && <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800" role="status">{notice}</p>}
        {error && <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}

        {post.status === "approved" &&
          (user ? (
            <form onSubmit={sendReply} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <label htmlFor="reply" className="text-sm font-semibold text-slate-900">Your reply</label>
              <textarea
                id="reply"
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                rows={4}
                minLength={2}
                maxLength={2000}
                required
                placeholder="Share what you know. Please don't post phone numbers or emails."
                className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
              />
              <button type="submit" disabled={sending} className="mt-2 min-h-[48px] w-full rounded-xl bg-indigo-600 px-6 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 sm:w-auto">
                {sending ? "Posting…" : "Post reply"}
              </button>
            </form>
          ) : (
            <p className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-900">
              <Link to="/login" className="font-semibold underline">Log in</Link> to reply.
            </p>
          ))}
      </section>
    </article>
  );
}
