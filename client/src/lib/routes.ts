/**
 * Pages that exist in the new app. Links from content (guides, AI answers) to a page
 * that isn't built yet are hidden instead of leading nowhere.
 * Add each module's path here when it is migrated.
 */
export const AVAILABLE_PATHS = new Set<string>([
  "/dashboard",
  "/profile",
  "/countries",
  "/universities",
  "/scholarships",
  "/professors",
  "/guides",
  "/tracker",
  "/visa",
  "/community",
  "/documents",
  "/assistant",
  "/admin",
  "/explore",
  "/compare",
]);

export function isAvailable(path: string | null | undefined): path is string {
  if (!path) return false;
  const base = "/" + (path.split("?")[0].split("/")[1] ?? "");
  return AVAILABLE_PATHS.has(base);
}
