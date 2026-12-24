import { geoArea, type GeoPermissibleObjects } from "d3-geo";
import { useEffect, useState } from "react";
import { feature } from "topojson-client";
import { ISO_NUMERIC } from "./isoNumeric";

export type CountryFeature = GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon, { name: string }> & { id?: string | number };

export interface World {
  features: CountryFeature[];
  /** By ISO alpha-2 code (DE, PK, ...). */
  byCode: Map<string, CountryFeature>;
}

let cache: Promise<World> | null = null;

/** The world's country shapes (loaded once, on first use, from the world-atlas package). */
export function loadWorld(): Promise<World> {
  if (!cache) {
    cache = import("world-atlas/countries-110m.json").then((mod) => {
      const topo = (mod as unknown as { default: unknown }).default ?? mod;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const fc = feature(topo as any, (topo as any).objects.countries) as unknown as GeoJSON.FeatureCollection<GeoJSON.Polygon | GeoJSON.MultiPolygon, { name: string }>;
      const features = (fc.features as CountryFeature[]).filter((f) => f.properties.name !== "Antarctica");
      const byNumeric = new Map(features.map((f) => [String(Number(f.id)), f]));
      const byCode = new Map<string, CountryFeature>();
      for (const [code, num] of Object.entries(ISO_NUMERIC)) {
        const f = byNumeric.get(String(Number(num)));
        if (f) byCode.set(code, f);
      }
      return { features, byCode };
    });
  }
  return cache;
}

export function useWorld(): World | null {
  const [world, setWorld] = useState<World | null>(null);
  useEffect(() => {
    let alive = true;
    loadWorld().then((w) => alive && setWorld(w)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return world;
}

/** A country's main land only: far-away islands and territories (Alaska, French Guiana) would
 * shrink the outline, so polygons smaller than a quarter of the largest are left out. */
export function mainland(f: CountryFeature): GeoPermissibleObjects {
  if (f.geometry.type !== "MultiPolygon") return f;
  const polys = f.geometry.coordinates.map((c) => ({ c, a: geoArea({ type: "Polygon", coordinates: c } as GeoJSON.Polygon) }));
  const biggest = Math.max(...polys.map((p) => p.a));
  return { type: "MultiPolygon", coordinates: polys.filter((p) => p.a >= biggest * 0.25).map((p) => p.c) } as GeoJSON.MultiPolygon;
}
