import type { ReactNode } from "react";
import { AuthProvider } from "../features/auth";

// Proveedores globales de la app. Los que lleguen más adelante (tema, query
// client, etc.) se añaden aquí y App.tsx no cambia.
export default function AppProviders({ children }: { children: ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}
