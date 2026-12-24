import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// Plus Jakarta Sans for the public site, Manrope for the student's own area (dashboard,
// applications, documents, profile).
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/manrope";
import "./index.css";
import { App } from "./App";
import { ToastProvider } from "./components/ui/Toast";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ToastProvider>
      <App />
    </ToastProvider>
  </StrictMode>
);
