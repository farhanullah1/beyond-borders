/** @type {import('tailwindcss').Config} */

// Beyond Borders colours: Oxford navy for text, scholar blue for actions, laurel gold for
// highlights, teal for good news and coral for deadlines. The old indigo/violet/fuchsia names
// are remapped here so no purple can slip back in.
const ink = {
  50: "#F5F7FA", 100: "#EDF1F6", 200: "#DCE3EC", 300: "#C3CDDA", 400: "#93A1B5",
  500: "#66758C", 600: "#4B5A71", 700: "#33445E", 800: "#1E3150", 900: "#0F2547", 950: "#0A1A33",
};
const avion = {
  50: "#EEF3FF", 100: "#DCE6FE", 200: "#BFD0FC", 300: "#93B0F8", 400: "#5F88F0",
  500: "#3366E6", 600: "#1E4FD1", 700: "#1A40AC", 800: "#1B378A", 900: "#1C326F", 950: "#141F44",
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
  500: "#DF5443", 600: "#D33A2C", 700: "#AD2D21", 800: "#8F291F", 900: "#772820", 950: "#40110C",
};
const gold = {
  50: "#FEF8EC", 100: "#FCEDCB", 200: "#F8D993", 300: "#F3C05A", 400: "#EDB043", 500: "#E3A12F",
  600: "#CC7A16", 700: "#A95815", 800: "#894518", 900: "#713917", 950: "#411C08",
};
const pine = {
  50: "#EEFBF5", 100: "#D6F4E6", 200: "#B0E8D1", 300: "#7CD5B6", 400: "#47BA96", 500: "#259F7D",
  600: "#178064", 700: "#147A5C", 800: "#135443", 900: "#124538", 950: "#072720",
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
        paper: "#F6F8FC",
        coral: stamp,
      },
      fontFamily: {
        sans: ['"Figtree Variable"', "ui-sans-serif", "system-ui", "-apple-system", '"Segoe UI"', "sans-serif"],
        display: ['"Fraunces Variable"', "Georgia", '"Times New Roman"', "serif"],
      },
      boxShadow: {
        // One soft, slightly blue shadow for things that float (menus, dialogs); cards use borders.
        float: "0 12px 32px -12px rgba(15, 39, 66, 0.25), 0 2px 6px -2px rgba(15, 39, 66, 0.08)",
        card: "0 1px 0 rgba(15, 37, 71, 0.03), 0 10px 24px -18px rgba(15, 37, 71, 0.35)",
      },
    },
  },
  plugins: [],
};
