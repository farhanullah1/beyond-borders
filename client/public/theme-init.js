// Applies the saved (or system) theme before the page paints, so there's no white flash.
(function () {
  var t = null;
  try { t = localStorage.getItem("bb-theme"); } catch (e) {}
  if (t !== "dark" && t !== "light") t = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  if (t === "dark") document.documentElement.classList.add("dark");
})();
