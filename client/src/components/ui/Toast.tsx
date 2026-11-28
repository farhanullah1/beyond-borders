import { AnimatePresence, motion } from "framer-motion";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

type Tone = "info" | "success" | "warning";
interface ToastItem {
  id: number;
  title: string;
  body?: string;
  tone: Tone;
}

const ToastContext = createContext<(t: Omit<ToastItem, "id" | "tone"> & { tone?: Tone }) => void>(() => undefined);

export function useToast() {
  return useContext(ToastContext);
}

const ICON: Record<Tone, string> = { info: "ℹ️", success: "✅", warning: "🔒" };

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const next = useRef(1);
  const push = useCallback((t: Omit<ToastItem, "id" | "tone"> & { tone?: Tone }) => {
    const id = next.current++;
    setItems((list) => [...list.slice(-2), { id, tone: "info", ...t }]);
    window.setTimeout(() => setItems((list) => list.filter((x) => x.id !== id)), 3800);
  }, []);

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-20 z-[70] flex flex-col items-center gap-2 px-4">
        <AnimatePresence>
          {items.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: -16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.96 }}
              transition={{ type: "spring", stiffness: 420, damping: 30 }}
              className="bb-glass pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border p-4 shadow-2xl shadow-indigo-500/10"
              role="status"
            >
              <span aria-hidden="true" className="text-lg leading-6">{ICON[t.tone]}</span>
              <div className="min-w-0">
                <p className="font-semibold text-slate-900">{t.title}</p>
                {t.body && <p className="mt-0.5 text-sm text-slate-600">{t.body}</p>}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
