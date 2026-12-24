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
    return <div className="bb-skeleton aspect-[960/470] w-full rounded-xl" role="status" aria-label="Loading map" />;
  }

  const markers: { c: Country; x: number; y: number; lx: number; ly: number }[] = shapes
    .filter((f) => byNumeric.has(String(Number(f.id))))
    .map((f) => {
      const c = byNumeric.get(String(Number(f.id)))!;
      const [x, y] = path.centroid(f as GeoPermissibleObjects);
      // Large countries: use their capital area rather than the geometric centre.
      // (France's shape includes French Guiana and Malaysia's includes Borneo, so fix those too.)
      const fix: Record<string, [number, number]> = {
        US: [-98, 39], CN: [104, 34], CA: [-100, 56], FR: [2.4, 46.6], MY: [102, 4.2], NL: [5.3, 52.2], AU: [134, -25],
      };
      const pos = fix[c.code] ? projection(fix[c.code]) : [x, y];
      return { c, x: pos?.[0] ?? x, y: pos?.[1] ?? y, lx: 0, ly: -14 };
    });
  // Label a pin only when it has room. Pins in busy regions (most of Europe) show their name on
  // hover or keyboard focus instead, so labels never pile up on top of each other.
  const labelled = new Set(markers.filter((m) => !markers.some((o) => o !== m && Math.hypot(o.x - m.x, o.y - m.y) < 42)).map((m) => m.c.id));

  return (
    <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-white">
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label="World map of study destinations">
        <defs>
          <pattern id="bb-sea" width="8" height="8" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="0.7" className="fill-slate-200 dark:fill-slate-700" />
          </pattern>
        </defs>
        <rect width={W} height={H} fill="url(#bb-sea)" />
        <g>
          {shapes.map((f, i) => {
            const c = byNumeric.get(String(Number(f.id)));
            const d = path(f as GeoPermissibleObjects) ?? "";
            return (
              <motion.path
                key={`${f.id}-${i}`}
                d={d}
                className={c ? "cursor-pointer fill-indigo-300 outline-none transition-colors hover:fill-indigo-600 focus-visible:fill-gold-500 dark:fill-indigo-500 dark:hover:fill-indigo-300" : "fill-slate-200 dark:fill-slate-700/60"}
                stroke="currentColor"
                strokeWidth={0.4}
                style={{ color: "rgba(255,255,255,0.6)" }}
                tabIndex={c ? 0 : -1}
                role={c ? "link" : undefined}
                aria-label={c ? `${c.name}: open country` : undefined}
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
        {/* A pin on each destination */}
        {markers.map((m) => (
          <g key={m.c.id} transform={`translate(${m.x} ${m.y})`} className="cursor-pointer" onClick={() => navigate(`/countries/${m.c.slug}`)}>
            <circle r={5} fill="#ffffff" stroke="#D33A2C" strokeWidth={2.5} />
            {labelled.has(m.c.id) && (
              <text y={-11} textAnchor="middle" className="bb-map-label pointer-events-none select-none text-[12.5px] font-semibold" style={{ paintOrder: "stroke", strokeWidth: 3.5 }}>
                {m.c.name}
              </text>
            )}
          </g>
        ))}
      </svg>

      {hover && (
        <div
          className="pointer-events-none absolute z-10 w-56 -translate-x-1/2 -translate-y-[115%] rounded-lg border border-slate-200 bg-white p-3 shadow-float"
          style={{ left: `${Math.min(85, Math.max(15, hover.x))}%`, top: `${Math.max(30, hover.y)}%` }}
        >
          <p className="font-bold text-slate-900">
            {hover.c.flag_emoji} {hover.c.name}
          </p>
          <p className="mt-1 text-xs text-slate-600">Tuition: {usd(hover.c.tuition_min_usd)}–{usd(hover.c.tuition_max_usd)} / year</p>
          <p className="text-xs text-slate-600">Living: {usd(hover.c.living_cost_monthly_min_usd)}–{usd(hover.c.living_cost_monthly_max_usd)} / month</p>
          <p className="mt-1 text-xs font-semibold text-indigo-700">Open the country page</p>
        </div>
      )}

      <div className="pointer-events-none absolute bottom-3 left-4 flex items-center gap-2 text-xs font-medium text-slate-600">
        <span className="h-3 w-3 rounded-sm bg-indigo-300 dark:bg-indigo-500" /> Destinations with guides on Beyond Borders
      </div>
    </div>
  );
}
