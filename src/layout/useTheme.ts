import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";
export type ThemePreference = Theme | "system";

const STORAGE_KEY = "theme";
const listeners = new Set<() => void>();

function readPreference(): ThemePreference {
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved === "light" || saved === "dark" ? saved : "system";
}

function systemTheme(): Theme {
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function resolve(preference: ThemePreference): Theme {
  return preference === "system" ? systemTheme() : preference;
}

// Aplica el tema guardado (o el del sistema) al <html>. Se llama una vez al
// arrancar el panel.
export function applyTheme() {
  document.documentElement.setAttribute(
    "data-theme",
    resolve(readPreference()),
  );
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setThemePreference(preference: ThemePreference) {
  if (preference === "system") localStorage.removeItem(STORAGE_KEY);
  else localStorage.setItem(STORAGE_KEY, preference);
  applyTheme();
  listeners.forEach((listener) => listener());
}

// Un solo estado de tema para todo el panel: lo que cambie un componente lo
// ven los demás.
export function useTheme() {
  const preference = useSyncExternalStore(
    subscribe,
    readPreference,
    () => "system" as ThemePreference,
  );
  const theme = resolve(preference);

  return {
    /** Lo que eligió la persona: light, dark o system. */
    preference,
    /** El tema que se está viendo ahora: light o dark. */
    theme,
    isDark: theme === "dark",
    setTheme: setThemePreference,
  };
}