import { geoCentroid, geoDistance, geoGraticule10, geoOrthographic, geoPath } from "d3-geo";
import { Flag } from "./ui/Flag";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Country } from "../api/client";
import { HOME, PIN_AT, kusd } from "../lib/countryMeta";
import { useWorld, type CountryFeature } from "../lib/world";

const SPEED = 5; // degrees a second while it turns by itself
const DRAG = 0.32; // degrees per pixel dragged

interface Spot {
  country: Country;
  feature: CountryFeature | undefined;
  at: [number, number];
}

/**
 * A globe that turns slowly and can be dragged. Beyond Borders' destinations are coloured; point
 * at one to see its costs, tap it to open its guide. Pakistan is marked as home. It stops turning
 * while someone is using it, when it's off screen, and for people who prefer less motion.
 */
export function Globe({
  countries,
  size = 520,
  onDark = false,
  interactive = true,
  start = [45, 22],
  className = "",
}: {
  countries: Country[];
  size?: number;
  onDark?: boolean;
  interactive?: boolean;
  start?: [number, number];
  className?: string;
}) {
  const world = useWorld();
  const navigate = useNavigate();
  const wrapRef = useRef<HTMLDivElement>(null);
  const landRef = useRef<SVGPathElement>(null);
  const gridRef = useRef<SVGPathElement>(null);
  const destRefs = useRef<(SVGPathElement | null)[]>([]);
  const pinRefs = useRef<(SVGGElement | null)[]>([]);
  const homeRef = useRef<SVGGElement>(null);
  const rotation = useRef<[number, number]>([-start[0], -start[1]]);
  const paused = useRef(false);
  const dragging = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const resumeAt = useRef(0);
  const [tip, setTip] = useState<{ spot: Spot; x: number; y: number } | null>(null);

  const r = size / 2 - 6;
  const projection = useMemo(() => geoOrthographic().scale(r).translate([size / 2, size / 2]).clipAngle(90).precision(0.6), [r, size]);
  const path = useMemo(() => geoPath(projection), [projection]);

  const spots: Spot[] = useMemo(() => {
    if (!world) return [];
    return countries.map((c) => {
      const code = c.code?.toUpperCase() ?? "";
      const feature = world.byCode.get(code);
      const at = PIN_AT[code] ?? (feature ? (geoCentroid(feature) as [number, number]) : [0, 0]);
      return { country: c, feature, at };
    });
  }, [world, countries]);

  const otherLand = useMemo(() => {
    if (!world) return null;
    const dest = new Set(spots.map((s) => s.feature));
    return { type: "FeatureCollection", features: world.features.filter((f) => !dest.has(f)) } as GeoJSON.FeatureCollection;
  }, [world, spots]);

  // Draw by hand on every frame (no React re-render), so turning stays smooth.
  useEffect(() => {
    if (!world || !otherLand) return;
    const grid = geoGraticule10();
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    let visible = true;
    let frame = 0;
    let last = performance.now();

    const draw = () => {
      projection.rotate([rotation.current[0], rotation.current[1], 0]);
      const centre: [number, number] = [-rotation.current[0], -rotation.current[1]];
      landRef.current?.setAttribute("d", path(otherLand) ?? "");
      gridRef.current?.setAttribute("d", path(grid) ?? "");
      spots.forEach((s, i) => {
        destRefs.current[i]?.setAttribute("d", s.feature ? path(s.feature) ?? "" : "");
        const pin = pinRefs.current[i];
        if (pin) {
          const front = geoDistance(s.at, centre) < Math.PI / 2 - 0.08;
          const p = projection(s.at);
          pin.style.display = front && p ? "" : "none";
          if (front && p) pin.setAttribute("transform", `translate(${p[0].toFixed(1)} ${p[1].toFixed(1)})`);
        }
      });
      const home = homeRef.current;
      if (home) {
        const front = geoDistance(HOME.lonlat, centre) < Math.PI / 2 - 0.08;
        const p = projection(HOME.lonlat);
        home.style.display = front && p ? "" : "none";
        if (front && p) home.setAttribute("transform", `translate(${p[0].toFixed(1)} ${p[1].toFixed(1)})`);
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(64, now - last) / 1000;
      last = now;
      if (!reduce && visible && !paused.current && !dragging.current && now > resumeAt.current) {
        rotation.current[0] = (rotation.current[0] + SPEED * dt) % 360;
        draw();
      }
      frame = requestAnimationFrame(tick);
    };

    draw();
    frame = requestAnimationFrame(tick);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
    });
    if (wrapRef.current) io.observe(wrapRef.current);
    const redraw = () => draw();
    window.addEventListener("bb-globe-redraw", redraw);
    return () => {
      cancelAnimationFrame(frame);
      io.disconnect();
      window.removeEventListener("bb-globe-redraw", redraw);
    };
  }, [world, otherLand, spots, path, projection]);

  function onPointerDown(e: React.PointerEvent) {
    if (!interactive) return;
    // No pointer capture yet: with capture, the browser sends the click to the globe itself and
    // a country under the pointer never hears it. Capture starts once the pointer really drags.
    dragging.current = { x: e.clientX, y: e.clientY, moved: false };
  }
  function onPointerMove(e: React.PointerEvent) {
    const d = dragging.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) > 3) {
      d.moved = true;
      (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    }
    d.x = e.clientX;
    d.y = e.clientY;
    rotation.current = [rotation.current[0] + dx * DRAG, Math.max(-65, Math.min(65, rotation.current[1] - dy * DRAG))];
    setTip(null);
    window.dispatchEvent(new Event("bb-globe-redraw"));
  }
  function onPointerUp() {
    if (dragging.current) resumeAt.current = performance.now() + 2500;
    // Keep `moved` until the click handler has seen it.
    setTimeout(() => (dragging.current = null), 0);
  }

  function open(s: Spot) {
    if (dragging.current?.moved) return;
    navigate(`/countries/${s.country.slug}`);
  }
  function show(s: Spot, e: React.PointerEvent | React.MouseEvent) {
    if (!interactive || dragging.current) return;
    paused.current = true;
    const box = wrapRef.current?.getBoundingClientRect();
    if (box) setTip({ spot: s, x: e.clientX - box.left, y: e.clientY - box.top });
  }
  function hide() {
    paused.current = false;
    resumeAt.current = performance.now() + 600;
    setTip(null);
  }

  return (
    <div ref={wrapRef} className={`relative ${className}`} style={{ maxWidth: size }}>
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className={`bb-globe h-auto w-full ${onDark ? "on-dark" : ""} ${interactive ? "cursor-grab active:cursor-grabbing" : ""}`}
        role="img"
        aria-label={`Globe showing Beyond Borders' ${countries.length} study destinations`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <defs>
          <radialGradient id="bb-sea" cx="36%" cy="30%" r="75%">
            <stop offset="0%" className="sea-a" />
            <stop offset="55%" className="sea-b" />
            <stop offset="100%" className="sea-c" />
          </radialGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="url(#bb-sea)" />
        <path ref={gridRef} className="grid" />
        <path ref={landRef} className="land" />
        {spots.map((s, i) => (
          <path
            key={s.country.id}
            ref={(el) => (destRefs.current[i] = el)}
            className={`dest ${tip?.spot === s ? "on" : ""}`}
            onPointerEnter={(e) => show(s, e)}
            onPointerLeave={hide}
            onClick={() => open(s)}
          />
        ))}
        <g ref={homeRef} aria-hidden="true">
          <circle r="9" className="home-ring" opacity="0.35" />
          <circle r="4.5" className="home" />
          <text x="9" y="-8" className="label">{HOME.name}</text>
        </g>
        {spots.map((s, i) => (
          <g
            key={s.country.id}
            ref={(el) => (pinRefs.current[i] = el)}
            className="cursor-pointer"
            onPointerEnter={(e) => show(s, e)}
            onPointerLeave={hide}
            onClick={() => open(s)}
          >
            <circle r="9" fill="transparent" />
            <circle r="3.6" className="pin" />
          </g>
        ))}
        <circle cx={size / 2} cy={size / 2} r={r} className="rim" />
      </svg>
      {tip && (
        <div
          className="pointer-events-none absolute z-10 w-52 -translate-x-1/2 -translate-y-[calc(100%+14px)] rounded-xl border border-slate-200 bg-white p-3 text-left shadow-float"
          style={{ left: Math.max(104, Math.min(size - 104, tip.x)), top: tip.y }}
          role="status"
        >
          <p className="font-display text-base font-semibold text-slate-900">
            <Flag emoji={tip.spot.country.flag_emoji} /> {tip.spot.country.name}
          </p>
          <p className="mt-0.5 text-xs text-slate-600">
            Tuition from {tip.spot.country.tuition_min_usd === 0 ? "free" : `${kusd(tip.spot.country.tuition_min_usd)} a year`}
            , living from {kusd(tip.spot.country.living_cost_monthly_min_usd)} a month
          </p>
          <p className="mt-1.5 text-xs font-semibold text-avion-700">Tap to open the guide</p>
        </div>
      )}
    </div>
  );
}
