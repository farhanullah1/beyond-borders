import { useEffect, useState } from "react";
import type { Country } from "../api/client";
import { airportFor, kusd } from "../lib/travel";
import { Icon } from "./ui/Icon";

const ROWS = 5;
// Board names are short, like real departure boards.
const SHORT: Record<string, string> = { "United States": "USA", "United Kingdom": "UK", "South Korea": "S. Korea" };

/** One split-flap cell row: each character sits on its own tile and flips when it changes. */
function Flaps({ text, width, tone = "" }: { text: string; width: number; tone?: string }) {
  const chars = text.toUpperCase().padEnd(width).slice(0, width).split("");
  return (
    <span className="flex gap-[2px]">
      {chars.map((ch, i) => (
        <span key={`${i}-${ch}`} className={`bb-flap ${tone}`} style={{ animationDelay: `${i * 28}ms` }}>
          {ch === " " ? "\u00A0" : ch}
        </span>
      ))}
    </span>
  );
}

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Karachi" });
}

/**
 * An airport departures board that flips through the destinations with their real costs.
 * Decorative (the same facts are in the cards below), so it is hidden from screen readers.
 */
export function DepartureBoard({ countries }: { countries: Country[] }) {
  const [page, setPage] = useState(0);
  const clock = useClock();
  useEffect(() => {
    if (countries.length <= ROWS) return;
    const t = setInterval(() => setPage((p) => p + 1), 5000);
    return () => clearInterval(t);
  }, [countries.length]);

  const list = countries.length ? countries : [];
  const rows = Array.from({ length: Math.min(ROWS, list.length || ROWS) }, (_, i) => {
    if (!list.length) return null;
    const index = (page * ROWS + i) % list.length;
    return { c: list[index], index };
  });

  return (
    <div className="bb-board" aria-hidden="true">
      <div className="flex items-center justify-between border-b border-white/10 px-4 pb-3 pt-3.5">
        <span className="flex items-center gap-2 text-sm font-semibold text-[#FFC24A]">
          <Icon name="plane" className="h-4 w-4 -rotate-12" /> Departures from Islamabad
        </span>
        <span className="font-display text-sm font-semibold tabular-nums text-white/70">{clock} ISB</span>
      </div>
      <div className="grid grid-cols-[auto_1fr_auto] gap-x-3 gap-y-2 px-4 pb-4 pt-3 sm:grid-cols-[auto_auto_1fr_auto]">
        <span className="hidden text-[11px] font-medium text-white/45 sm:block">Flight</span>
        <span className="text-[11px] font-medium text-white/45">Gate</span>
        <span className="text-[11px] font-medium text-white/45">Destination</span>
        <span className="text-[11px] font-medium text-white/45">Tuition</span>
        {rows.map((r, i) =>
          r ? (
            <div key={i} className="contents">
              <span className="hidden sm:block"><Flaps text={`BB${String(101 + r.index)}`} width={5} /></span>
              <Flaps text={airportFor(r.c.code, r.c.name, r.index).code} width={3} tone="bb-flap-blue" />
              <span className="min-w-0 overflow-hidden"><Flaps text={SHORT[r.c.name] ?? r.c.name} width={11} /></span>
              <Flaps text={r.c.tuition_min_usd === 0 ? "FREE" : `${kusd(r.c.tuition_min_usd)}+`} width={6} tone={r.c.tuition_min_usd === 0 ? "bb-flap-green" : "bb-flap-amber"} />
            </div>
          ) : (
            <div key={i} className="contents">
              <span className="hidden sm:block"><Flaps text="" width={5} /></span>
              <Flaps text="" width={3} />
              <Flaps text="" width={11} />
              <Flaps text="" width={6} />
            </div>
          )
        )}
      </div>
    </div>
  );
}
