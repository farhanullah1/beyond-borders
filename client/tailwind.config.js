/** @type {import('tailwindcss').Config} */

// Beyond Borders colours ("Search and compare"): deep ink navy for text, cobalt blue for
// actions, sunny yellow for highlights, green for good news and coral red for deadlines.
// The old indigo/violet/fuchsia names are remapped here so no purple can slip back in.
const ink = {
  50: "#F4F7FC", 100: "#EAF0F8", 200: "#DCE4EF", 300: "#C5D0E0", 400: "#94A2BA",
  500: "#66748E", 600: "#4A5874", 700: "#34425E", 800: "#1E2C48", 900: "#0E1A33", 950: "#08112A",
};
const avion = {
  50: "#EEF3FF", 100: "#DDE7FF", 200: "#BFD1FF", 300: "#93B2FF", 400: "#5E8BF8",
  500: "#3A6CEE", 600: "#1F55E0", 700: "#1A45BE", 800: "#183A97", 900: "#1A3478", 950: "#13204A",
};
const harbor = {
  50: "#EFF4FB", 100: "#DCE7F5", 200: "#BACFEA", 300: "#8AAFDA", 400: "#5888C6",
  500: "#366AAE", 600: "#265392", 700: "#1F4376", 800: "#1C3962", 900: "#183052", 950: "#0F1F37",
};
const sky = {
  50: "#EEF8FF", 100: "#D9EEFF", 200: "#BCE2FF", 300: "#8ED1FF", 400: "#59B6FB",
  500: "#3398F6", 600: "#1D7BEB", 700: "#1764D0", 800: "#1951A8", 900: "#1A4684", 950: "#152C51",
};
const stamp = {
  50: "#FDF3F2", 100: "#FCE5E2", 200: "#F9CFC9", 300: "#F4ADA3", 400: "#EB7E6F",
  500: "#E0563F", 600: "#C4321F", 700: "#B42318", 800: "#8F291F", 900: "#772820", 950: "#40110C",
};
const gold = {
  50: "#FFF8E6", 100: "#FFEFC2", 200: "#FFE08A", 300: "#FFD45E", 400: "#FFC53D", 500: "#F5B320",
  600: "#D99207", 700: "#9A5B06", 800: "#7E4A0B", 900: "#683D0E", 950: "#3B2005",
};
const pine = {
  50: "#ECFAF2", 100: "#D3F3E1", 200: "#A9E6C4", 300: "#74D3A1", 400: "#3FBB7B", 500: "#12A150",
  600: "#0B7A3B", 700: "#096B33", 800: "#0D5E31", 900: "#0D4D29", 950: "#052A15",
};

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        ink, avion, harbor, stamp, gold, pine, sky,
        slate: ink,
        indigo: avion,
        blue: avion,
        violet: harbor,
        purple: harbor,
        fuchsia: sky,
        pink: stamp,
        rose: stamp,
        red: stamp,
        amber: gold,
        emerald: pine,
        paper: "#FFFFFF",
        coral: stamp,
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans Variable"', "ui-sans-serif", "system-ui", "-apple-system", '"Segoe UI"', "sans-serif"],
        // Headings use the same family, heavier and tighter (no serif any more).
        display: ['"Plus Jakarta Sans Variable"', "ui-sans-serif", "system-ui", "-apple-system", '"Segoe UI"', "sans-serif"],
        app: ['"Manrope Variable"', "ui-sans-serif", "system-ui", "-apple-system", '"Segoe UI"', "sans-serif"],
      },
      boxShadow: {
        // One soft, slightly blue shadow for things that float (menus, dialogs); cards use borders.
        float: "0 12px 32px -12px rgba(14, 26, 51, 0.25), 0 2px 6px -2px rgba(14, 26, 51, 0.08)",
        card: "0 1px 0 rgba(14, 26, 51, 0.03), 0 10px 24px -18px rgba(14, 26, 51, 0.35)",
        search: "0 24px 48px -28px rgba(14, 26, 51, 0.35)",
      },
    },
  },
  plugins: [],
};
