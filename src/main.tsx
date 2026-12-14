import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./i18n";
import App from "./app/App";
import { supabase } from "./lib/supabaseClient";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js");
  });
}

// Solo en desarrollo: `supabase` disponible en la consola del navegador.
declare global {
  interface Window {
    supabase?: typeof supabase;
  }
}

if (import.meta.env.DEV) {
  window.supabase = supabase;
}
