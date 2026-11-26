import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";

type Queue = Awaited<ReturnType<typeof api.getModerationQueue>>;

export function ModerationPage() {
  const [queue, setQueue] = useState<Queue | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    api.getModerationQueue().then(setQueue).catch((e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  async function act(kind: "post" | "reply", id: number, action: "approve" | "remove") {
    const note = action === "remove" ? window.prompt("Reason for removing (optional, kept for the record):") ?? undefined : undefined;
    setBusy(`${kind}-${id}`);
    try {
      await api.moderate(kind, id, action, note);
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  if (error) return <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">{error}</p>;
  if (!queue) return <p className="py-10 text-center text-slate-500">Loading the queue…</p>;

  const buttons = (kind: "post" | "reply", id: number) => (
    <div className="mt-3 flex gap-2">
      <button type="button" disabled={busy === `${kind}-${id}`} onClick={() => act(kind, id, "approve")} className="min-h-[44px] rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white disabled:opacity-60">Approve</button>
      <button type="button" disabled={busy === `${kind}-${id}`} onClick={() => act(kind, id, "remove")} className="min-h-[44px] rounded-xl bg-red-600 px-4 text-sm font-semibold text-white disabled:opacity-60">Remove</button>
    </div>
  );

  const empty = queue.posts.length + queue.replies.length === 0;

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">Moderation</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Review queue</h1>
        <p className="mt-1 text-sm text-slate-600">
          Held posts and replies, plus {queue.reports.length} open {queue.reports.length === 1 ? "report" : "reports"}.
        </p>
      </header>

      {empty && <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-600">Nothing to review. 🎉</p>}

      {queue.posts.map((p) => (
        <div key={`p${p.id}`} className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase text-amber-700">Post · {p.status.replace("_", " ")}</p>
          <Link to={`/community/${p.id}`} className="mt-1 block font-bold text-slate-900 underline">{p.title}</Link>
          <p className="mt-1 line-clamp-3 text-sm text-slate-700">{p.body}</p>
          <p className="mt-2 text-xs text-slate-500">By {p.author_name} · flags: {p.risk_flags?.join(", ") || "none"}{p.moderation_note ? ` · ${p.moderation_note}` : ""}</p>
          {buttons("post", p.id)}
        </div>
      ))}

      {queue.replies.map((r) => (
        <div key={`r${r.id}`} className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase text-amber-700">Reply · {r.status.replace("_", " ")}</p>
          <p className="mt-1 text-xs text-slate-500">On: <Link to={`/community/${r.post.id}`} className="underline">{r.post.title}</Link></p>
          <p className="mt-1 text-sm text-slate-700">{r.body}</p>
          <p className="mt-2 text-xs text-slate-500">By {r.author_name} · flags: {r.risk_flags?.join(", ") || "none"}</p>
          {buttons("reply", r.id)}
        </div>
      ))}
    </div>
  );
}
