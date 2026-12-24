// Applies the saved look before the page paints, so there's no flash. Day (white and blue) is
// the default; Night (dark navy) only when the person has picked it with the Day/Night switch.
(function () {
  var t = null;
  try { t = localStorage.getItem("bb-theme"); } catch (e) {}
  if (t === "dark") document.documentElement.classList.add("dark");
})();
