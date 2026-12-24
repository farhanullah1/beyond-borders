import { geoCentroid, geoEqualEarth, geoGraticule10, geoPath, type GeoPermissibleObjects } from "d3-geo";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { feature } from "topojson-client";
import type { Country } from "../api/client";
import { ISO_NUMERIC } from "../lib/isoNumeric";
import { ORIGIN, airportFor } from "../lib/travel";
import { Icon } from "./ui/Icon";

type Feature = GeoJSON.Feature<GeoJSON.Geometry, { name: string }> & { id?: string | number };

const W = 960;
const H = 470;
const usd = (n: number | null) => (n == null ? "?" : `$${n.toLocaleString("en-US")}`);

// A small aeroplane seen from above, nose pointing right (so it can follow a route).
const PLANE = "M8 0 6 -1 1.5 -1 -2.5 -6.2 -4 -6.2 -1.5 -1 -5.5 -1 -7 -3 -8 -3 -7 0 -8 3 -7 3 -5.5 1 -1.5 1 -4 6.2 -2.5 6.2 1.5 1 6 1Z";

// Where to put the pin for big or scattered countries (their geometric centre falls in the sea
// or far from where students go): lon/lat.
const PIN_AT: Record<string, [number, number]> = {
  US: [-98, 39], CN: [104, 34], CA: [-100, 56], FR: [2.4, 46.6], MY: [102, 4.2], NL: [5.3, 52.2], AU: [134, -25],
  GB: [-1.5, 52.6], JP: [138.5, 36], KR: [127.8, 36.4], SE: [15.5, 59.5], FI: [25.5, 62.5], IE: [-8, 53.3],
};

/**
 * In-flight map: the world at night with a route from Pakistan to every destination.
 * Hover or focus a destination (here or on its card) to light up its route; click to open it.
 */
export function WorldMap({ countries, highlight }: { countries: Country[]; highlight?: string | null }) {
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

  const { path, projection, grid } = useMemo(() => {
    const projection = geoEqualEarth().scale(178).translate([W / 2, H / 2 + 22]);
    const path = geoPath(projection);
    return { projection, path, grid: path(geoGraticule10()) ?? "" };
  }, []);

  if (!shapes) {
    return <div className="bb-flightmap aspect-[960/510] w-full animate-pulse rounded-2xl" role="status" aria-label="Loading map" />;
  }

  const origin = projection(ORIGIN.lonlat) ?? [0, 0];
  const markers = shapes
    .filter((f) => byNumeric.has(String(Number(f.id))))
    .map((f) => {
      const c = byNumeric.get(String(Number(f.id)))!;
      const lonlat = PIN_AT[c.code] ?? (geoCentroid(f as GeoPermissibleObjects) as [number, number]);
      const [x, y] = projection(lonlat) ?? [0, 0];
      const route = path({ type: "LineString", coordinates: [ORIGIN.lonlat, lonlat] } as GeoPermissibleObjects) ?? "";
      return { c, x, y, route };
    });
  const crowded = (m: { x: number; y: number }) => markers.some((o) => o !== m && Math.hypot(o.x - m.x, o.y - m.y) < 42);
  const activeSlug = hover?.c.slug ?? highlight ?? null;
  const active = markers.find((m) => m.c.slug === activeSlug);

  const show = (c: Country, x: number, y: number) => setHover({ c, x, y });

  return (
    <figure className="bb-flightmap relative overflow-hidden rounded-2xl text-white">
      <figcaption className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-2.5 text-xs">
        <span className="flex items-center gap-2 font-medium text-white/80">
          <Icon name="plane" className="h-4 w-4 text-[#FFC24A]" /> Routes from Pakistan
        </span>
        <span className="text-white/55">{active ? `${ORIGIN.code} to ${airportFor(active.c.code, active.c.name).code}, ${active.c.name}` : `${markers.length} destinations`}</span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label="World map with routes from Pakistan to each study destination">
        <path d={grid} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={0.6} />
        <g>
          {shapes.map((f, i) => {
            const d = path(f as GeoPermissibleObjects) ?? "";
            const c = byNumeric.get(String(Number(f.id)));
            const lit = c && c.slug === activeSlug;
            return (
              <path
                key={`${f.id}-${i}`}
                d={d}
                className={c ? "cursor-pointer outline-none transition-[fill] duration-200" : undefined}
                fill={c ? (lit ? "#FFC24A" : "#3B74F0") : "#1B3A63"}
                stroke="#0B2140"
                strokeWidth={0.5}
                tabIndex={c ? 0 : -1}
                role={c ? "link" : undefined}
                aria-label={c ? `${c.name}: open country` : undefined}
                onMouseMove={(e) => {
                  if (!c) return;
                  const box = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
                  show(c, ((e.clientX - box.left) / box.width) * 100, ((e.clientY - box.top) / box.height) * 100);
                }}
                onMouseLeave={() => setHover(null)}
                onFocus={() => {
                  const m = c && markers.find((x) => x.c.id === c.id);
                  if (m) show(c, (m.x / W) * 100, (m.y / H) * 100);
                }}
                onBlur={() => setHover(null)}
                onKeyDown={(e) => c && e.key === "Enter" && navigate(`/countries/${c.slug}`)}
                onClick={() => c && navigate(`/countries/${c.slug}`)}
              />
            );
          })}
        </g>

        {/* Flight routes: dotted and drifting, the active one solid with a plane flying it. */}
        <g pointerEvents="none">
          {markers.map((m) => (
            <path key={m.c.id} d={m.route} className={m === active ? "bb-route bb-route-active" : "bb-route"} />
          ))}
          {active && (
            <g>
              <path d={PLANE} fill="#FFFFFF" transform="scale(1.15)" />
              <animateMotion dur="2.8s" repeatCount="indefinite" rotate="auto" path={active.route} />
            </g>
          )}
        </g>

        {/* Pakistan: where every route starts. */}
        <g transform={`translate(${origin[0]} ${origin[1]})`} pointerEvents="none">
          <circle r={9} className="bb-origin-pulse" fill="#FFC24A" />
          <circle r={4.5} fill="#FFC24A" stroke="#0B2140" strokeWidth={1.5} />
          <text y={20} textAnchor="middle" className="fill-[#FFC24A] text-[12px] font-semibold" style={{ paintOrder: "stroke", stroke: "#0B2140", strokeWidth: 3 }}>
            Pakistan
          </text>
        </g>

        {markers.map((m) => (
          <g key={m.c.id} transform={`translate(${m.x} ${m.y})`} className="cursor-pointer" onClick={() => navigate(`/countries/${m.c.slug}`)}>
            <circle r={4.2} fill="#FFFFFF" stroke={m === active ? "#FFC24A" : "#0B2140"} strokeWidth={2} />
            {(!crowded(m) || m === active) && (
              <text y={-9} textAnchor="middle" className="pointer-events-none select-none fill-white text-[12px] font-semibold" style={{ paintOrder: "stroke", stroke: "#0B2140", strokeWidth: 3.5 }}>
                {m.c.name}
              </text>
            )}
          </g>
        ))}
      </svg>

      {hover && (
        <div
          className="pointer-events-none absolute z-10 w-56 -translate-x-1/2 -translate-y-[115%] rounded-lg border border-white/15 bg-[#0B2140]/95 p-3 text-white shadow-float"
          style={{ left: `${Math.min(85, Math.max(15, hover.x))}%`, top: `${Math.max(30, hover.y)}%` }}
        >
          <p className="font-semibold">
            {hover.c.flag_emoji} {hover.c.name}
          </p>
          <p className="mt-1 text-xs text-white/75">Tuition: {usd(hover.c.tuition_min_usd)}–{usd(hover.c.tuition_max_usd)} / year</p>
          <p className="text-xs text-white/75">Living: {usd(hover.c.living_cost_monthly_min_usd)}–{usd(hover.c.living_cost_monthly_max_usd)} / month</p>
          <p className="mt-1 text-xs font-semibold text-[#FFC24A]">Open the country page</p>
        </div>
      )}
    </figure>
  );
}
