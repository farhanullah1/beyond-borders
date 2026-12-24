import { geoAzimuthalEqualArea, geoCentroid, geoPath } from "d3-geo";
import { useMemo } from "react";
import { isDeepTone } from "../lib/countryMeta";
import { mainland, useWorld } from "../lib/world";

/** A country's outline, drawn from map data (so every destination, even ones added later, gets
 * its own shape). Fills with the current text colour unless a colour is given. */
export function CountryShape({ code, color, className = "", title }: { code: string; color?: string; className?: string; title?: string }) {
  const world = useWorld();
  const d = useMemo(() => {
    const f = world?.byCode.get(code.toUpperCase());
    if (!f) return null;
    const land = mainland(f);
    const [lon, lat] = geoCentroid(land);
    const projection = geoAzimuthalEqualArea().rotate([-lon, -lat]).fitExtent([[6, 6], [194, 194]], land);
    return geoPath(projection)(land);
  }, [world, code]);

  return (
    <svg
      viewBox="0 0 200 200"
      className={`bb-shape ${color && isDeepTone(color) ? "is-deep" : ""} ${className}`}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {d && <path d={d} fill={color ?? "currentColor"} />}
    </svg>
  );
}
