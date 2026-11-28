import { motion } from "framer-motion";
import { geoEqualEarth, geoPath, type GeoPermissibleObjects } from "d3-geo";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { feature } from "topojson-client";
import type { Country } from "../api/client";
import { ISO_NUMERIC } from "../lib/isoNumeric";

type Feature = GeoJSON.Feature<GeoJSON.Geometry, { name: string }> & { id?: string | number };

const W = 960;
const H = 470;
const usd = (n: number | null) => (n == null ? "?" : `$${n.toLocaleString("en-US")}`);

// Interactive world map: study destinations glow; hover (or tap) shows costs, click opens the country.
export function WorldMap({ countries }: { countries: Country[] }) {
  const [shapes, setShapes] = useState<Feature[] | null>(null);
  const [hover, setHover] = useState<{ c: Country; x: number; y: number } | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    let alive = true;
    import("world-atlas/countries-110m.json").then((mod) => {
      const topo = (mod as unknown as { default: unknown }).default ?? mod;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const fc = feature(topo as any, (topo as any).objects.countries) as unknown as GeoJSON.FeatureCollection<GeoJSON.Geometry, { name: string }>;
      if (alive) setShapes((fc.features as Feature[]).filter((f) => f.properties.name !== "Antarctica"));
    });
    return () => {
      alive = false;
    };
  }, []);

  const byNumeric = useMemo(() => {
    const m = new Map<string, Country>();
    for (const c of countries) {
      const n = ISO_NUMERIC[c.code?.toUpperCase()];
      if (n) m.set(String(Number(n)), c);
    }
    return m;
  }, [countries]);

  const { path, projection } = useMemo(() => {
    const projection = geoEqualEarth().scale(178).translate([W / 2, H / 2 + 22]);
    return { projection, path: geoPath(projection) };
  }, []);

  if (!shapes) {
    return <div className="bb-skeleton aspect-[960/470] w-full rounded-3xl" role="status" aria-label="Loading map" />;
  }

  const markers: { c: Country; x: number; y: number; lx: number; ly: number }[] = shapes
    .filter((f) => byNumeric.has(String(Number(f.id))))
    .map((f) => {
      const c = byNumeric.get(String(Number(f.id)))!;
      const [x, y] = path.centroid(f as GeoPermissibleObjects);
      // Large countries: use their capital area rather than the geometric centre.
      const fix: Record<string, [number, number]> = { US: [-98, 39], CN: [104, 34] };
      const pos = fix[c.code] ? projection(fix[c.code]) : [x, y];
      return { c, x: pos?.[0] ?? x, y: pos?.[1] ?? y, lx: 0, ly: -14 };
    });
  // Spread out labels of countries that sit close together (e.g. Germany, Italy, Hungary):
  // labels fan out to the side with a thin leader line back to the pin.
  const sorted = [...markers].sort((a, b) => a.y - b.y);
  const placed: { x: number; y: number }[] = [];
  for (const m of sorted) {
    const crowded = markers.filter((o) => o !== m && Math.hypot(o.x - m.x, o.y - m.y) < 60);
    if (crowded.length) {
      const rank = [m, ...crowded].sort((a, b) => a.y - b.y).indexOf(m);
      const left = m.x < 500;
      m.lx = left ? -70 : 70;
      m.ly = -46 + rank * 26;
    }
    let tries = 0;
    while (placed.some((p) => Math.abs(p.x - (m.x + m.lx)) < 80 && Math.abs(p.y - (m.y + m.ly)) < 18) && tries++ < 6) m.ly -= 20;
    placed.push({ x: m.x + m.lx, y: m.y + m.ly });
  }

  return (
    <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-indigo-50 via-white to-fuchsia-50 shadow-sm dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950" style={{ backgroundColor: "transparent" }}>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label="World map of study destinations">
        <defs>
          <linearGradient id="bb-dest" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#6366f1" />
            <stop offset="1" stopColor="#d946ef" />
          </linearGradient>
          <radialGradient id="bb-glow">
            <stop offset="0" stopColor="#a855f7" stopOpacity="0.55" />
            <stop offset="1" stopColor="#a855f7" stopOpacity="0" />
          </radialGradient>
        </defs>
        <g>
          {shapes.map((f, i) => {
            const c = byNumeric.get(String(Number(f.id)));
            const d = path(f as GeoPermissibleObjects) ?? "";
            return (
              <motion.path
                key={`${f.id}-${i}`}
                d={d}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.6, delay: (i % 40) * 0.008 }}
                className={c ? "cursor-pointer outline-none" : "fill-slate-200 dark:fill-slate-700/60"}
                fill={c ? "url(#bb-dest)" : undefined}
                stroke="currentColor"
                strokeWidth={0.4}
                style={{ color: "rgba(255,255,255,0.6)" }}
                tabIndex={c ? 0 : -1}
                role={c ? "link" : undefined}
                aria-label={c ? `${c.name}: open country` : undefined}
                whileHover={c ? { scale: 1.01, filter: "brightness(1.15)" } : undefined}
                onMouseMove={(e) => {
                  if (!c) return;
                  const box = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
                  setHover({ c, x: ((e.clientX - box.left) / box.width) * 100, y: ((e.clientY - box.top) / box.height) * 100 });
                }}
                onMouseLeave={() => setHover(null)}
                onFocus={() => {
                  if (!c) return;
                  const m = markers.find((x) => x.c.id === c.id);
                  if (m) setHover({ c, x: (m.x / W) * 100, y: (m.y / H) * 100 });
                }}
                onBlur={() => setHover(null)}
                onKeyDown={(e) => c && e.key === "Enter" && navigate(`/countries/${c.slug}`)}
                onClick={() => c && navigate(`/countries/${c.slug}`)}
              />
            );
          })}
        </g>
        {/* Pulsing pins on each destination */}
        {markers.map((m, i) => (
          <g key={m.c.id} transform={`translate(${m.x} ${m.y})`} className="cursor-pointer" onClick={() => navigate(`/countries/${m.c.slug}`)}>
            <motion.circle r={22} fill="url(#bb-glow)" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: [0.6, 1.25, 0.6], opacity: [0.9, 0.15, 0.9] }} transition={{ duration: 2.6, repeat: Infinity, delay: i * 0.3 }} />
            <motion.circle r={5.5} fill="#fff" stroke="#7c3aed" strokeWidth={2.5} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.6 + i * 0.12, type: "spring", stiffness: 300 }} />
            {(m.lx !== 0 || m.ly !== -14) && (
              <motion.line x1={0} y1={0} x2={m.lx} y2={m.ly + 4} stroke="#7c3aed" strokeWidth={1.2} strokeDasharray="3 3" initial={{ opacity: 0 }} animate={{ opacity: 0.7 }} transition={{ delay: 0.8 + i * 0.12, duration: 0.5 }} />
            )}
            <motion.text x={m.lx} y={m.ly} textAnchor={m.lx < 0 ? "end" : m.lx > 0 ? "start" : "middle"} className="pointer-events-none select-none fill-slate-800 text-[13px] font-bold dark:fill-slate-100" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 + i * 0.12 }} style={{ paintOrder: "stroke", stroke: "rgba(255,255,255,0.9)", strokeWidth: 3.5 }}>
              {m.c.flag_emoji} {m.c.name}
            </motion.text>
          </g>
        ))}
      </svg>

      {hover && (
        <div
          className="pointer-events-none absolute z-10 w-56 -translate-x-1/2 -translate-y-[115%] rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl"
          style={{ left: `${Math.min(85, Math.max(15, hover.x))}%`, top: `${Math.max(30, hover.y)}%` }}
        >
          <p className="font-bold text-slate-900">
            {hover.c.flag_emoji} {hover.c.name}
          </p>
          <p className="mt-1 text-xs text-slate-600">Tuition: {usd(hover.c.tuition_min_usd)}–{usd(hover.c.tuition_max_usd)} / year</p>
          <p className="text-xs text-slate-600">Living: {usd(hover.c.living_cost_monthly_min_usd)}–{usd(hover.c.living_cost_monthly_max_usd)} / month</p>
          <p className="mt-1 text-xs font-semibold text-indigo-700">Click to explore →</p>
        </div>
      )}

      <div className="pointer-events-none absolute bottom-3 left-4 flex items-center gap-2 text-xs font-medium text-slate-600">
        <span className="h-3 w-3 rounded-sm bg-gradient-to-br from-indigo-500 to-fuchsia-500" /> Study destinations on Beyond Borders
      </div>
    </div>
  );
}
