// Light/dark theme. The choice is remembered on this device; until the person picks one,
// the phone or computer's own setting is used. Storage can fail (private mode), so every
// access is guarded.
export type Theme = "light" | "dark";
const KEY = "bb-theme";

export function storedTheme(): Theme | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === "dark" || v === "light" ? v : null;
  } catch {
    return null;
  }
}

export function currentTheme(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

export function applyTheme(theme: Theme, remember = true) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "dark" ? "#0b1020" : "#4f46e5");
  if (remember) {
    try {
      localStorage.setItem(KEY, theme);
    } catch {
      /* not saved; fine */
    }
  }
}
