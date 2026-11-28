import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../api/client";
import { Icon, type IconName } from "./Icon";

interface Item {
  label: string;
  hint: string;
  to: string;
  icon: IconName;
  group: string;
}

const PAGES: Item[] = [
  { label: "Explore", hint: "Countries, universities, professors", to: "/explore", icon: "compass", group: "Pages" },
  { label: "Scholarships", hint: "Funding and your matches", to: "/scholarships", icon: "wallet", group: "Pages" },
  { label: "Compare countries", hint: "Costs side by side", to: "/compare", icon: "scale", group: "Pages" },
  { label: "Application guide", hint: "Step-by-step", to: "/guides", icon: "book", group: "Pages" },
  { label: "Tracker", hint: "My applications", to: "/tracker", icon: "list", group: "Pages" },
  { label: "Visa & departure", hint: "Checklists", to: "/visa", icon: "plane", group: "Pages" },
  { label: "Community", hint: "Questions and answers", to: "/community", icon: "chat", group: "Pages" },
  { label: "AI assistant", hint: "Ask anything", to: "/assistant", icon: "sparkle", group: "Pages" },
  { label: "My profile", hint: "Profile, applications, documents", to: "/profile", icon: "user", group: "Pages" },
];

let cache: Item[] | null = null;
async function loadIndex(): Promise<Item[]> {
  if (cache) return cache;
  const [c, s, p, g, u] = await Promise.allSettled([
    api.listCountries(),
    api.listScholarships({}),
    api.listProfessors({}),
    api.listGuides(),
    api.listUniversities({}),
  ]);
  const items: Item[] = [];
  if (c.status === "fulfilled") for (const x of c.value.data) items.push({ label: `${x.flag_emoji ?? ""} ${x.name}`.trim(), hint: x.tagline ?? "Country", to: `/countries/${x.slug}`, icon: "globe", group: "Countries" });
  if (s.status === "fulfilled") for (const x of s.value.data) items.push({ label: x.name, hint: `${x.country} · ${x.degree_level}`, to: `/scholarships/${x.id}`, icon: "wallet", group: "Scholarships" });
  if (u.status === "fulfilled") for (const x of u.value.data) items.push({ label: x.name, hint: [x.city, x.country].filter(Boolean).join(", "), to: `/universities/${x.id}`, icon: "building", group: "Universities" });
  if (p.status === "fulfilled") for (const x of (p.value as { data: { id: number; name: string; department: string | null }[] }).data) items.push({ label: x.name, hint: x.department ?? "Professor", to: `/professors/${x.id}`, icon: "cap", group: "Professors" });
  if (g.status === "fulfilled") for (const x of (g.value as { data: { slug: string; title: string }[] }).data) items.push({ label: x.title, hint: "Guide", to: `/guides/${x.slug}`, icon: "book", group: "Guides" });
  cache = items;
  return items;
}

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [index, setIndex] = useState<Item[]>([]);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    setQ("");
    setActive(0);
    loadIndex().then(setIndex).catch(() => setIndex([]));
    window.setTimeout(() => input.current?.focus(), 30);
  }, [open]);

  const results = useMemo(() => {
    const all = [...PAGES, ...index];
    const t = q.trim().toLowerCase();
    if (!t) return all.slice(0, 9);
    return all
      .map((i) => {
        const hay = `${i.label} ${i.hint} ${i.group}`.toLowerCase();
        const score = i.label.toLowerCase().startsWith(t) ? 3 : i.label.toLowerCase().includes(t) ? 2 : hay.includes(t) ? 1 : 0;
        return { i, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 12)
      .map((x) => x.i);
  }, [q, index]);

  function go(item: Item | undefined) {
    if (!item) return;
    onClose();
    navigate(item.to);
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] flex items-start justify-center px-4 pt-[12vh]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button type="button" aria-label="Close search" className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Quick search"
            initial={{ opacity: 0, y: -12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 400, damping: 32 }}
            className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center gap-3 border-b border-slate-100 px-4">
              <Icon name="search" className="h-5 w-5 text-slate-400" />
              <input
                ref={input}
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setActive(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setActive((a) => Math.min(a + 1, results.length - 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setActive((a) => Math.max(a - 1, 0));
                  } else if (e.key === "Enter") {
                    go(results[active]);
                  } else if (e.key === "Escape") onClose();
                }}
                placeholder="Search countries, scholarships, universities, professors…"
                aria-label="Search everything"
                className="h-14 min-w-0 flex-1 bg-transparent text-base text-slate-900 outline-none placeholder:text-slate-400"
              />
              <kbd className="hidden rounded-md border border-slate-200 px-1.5 py-0.5 text-xs text-slate-500 sm:block">Esc</kbd>
            </div>
            <ul className="max-h-[55vh] overflow-y-auto p-2" role="listbox">
              {results.length === 0 && <li className="p-6 text-center text-sm text-slate-500">No results for “{q}”.</li>}
              {results.map((r, i) => (
                <li key={`${r.group}-${r.to}`} role="option" aria-selected={i === active}>
                  <button
                    type="button"
                    onMouseEnter={() => setActive(i)}
                    onClick={() => go(r)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ${i === active ? "bg-indigo-50" : ""}`}
                  >
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${i === active ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600"}`}>
                      <Icon name={r.icon} className="h-4.5 h-[18px] w-[18px]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-slate-900">{r.label}</span>
                      <span className="block truncate text-xs text-slate-500">{r.hint}</span>
                    </span>
                    <span className="hidden text-[11px] font-medium uppercase tracking-wide text-slate-400 sm:block">{r.group}</span>
                  </button>
                </li>
              ))}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
