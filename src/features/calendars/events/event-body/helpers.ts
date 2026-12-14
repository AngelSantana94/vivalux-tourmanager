import { isVisolumeProvider, VISOLUME_LANGUAGE } from "../../../../shared/domain/tours";
import type { TourFormState } from "../types";
import type { NamedRef, TourMetaOf } from "./types";

// Siempre viene con prefijo de país, sin "+" y con espacios: "34 600 39 43 03"
export function formatPhoneDisplay(
  raw: string | null | undefined,
): string | null {
  if (!raw) return null;
  return `+${raw.trim()}`;
}

export function phoneToWhatsappDigits(
  raw: string | null | undefined,
): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  return digits || null;
}

// Mensaje de un error desconocido, o el texto de reserva si no trae ninguno.
export function errText(err: unknown, fallback: string): string {
  return (err instanceof Error && err.message) || fallback;
}

// Los tours de la Agenda de Bruselas llevan sus columnas extra, el briefing y
// dos filas con el nombre de su columna.
export function isBruselasTour(meta: TourMetaOf): boolean {
  return (
    String(meta.sheetSource ?? "")
      .trim()
      .toLowerCase() === "bruselas"
  );
}

// Visolume: idioma siempre Español y bloqueado. Se mira el proveedor que está
// elegido ahora mismo (en edición puede cambiar antes de guardar).
export function resolveLanguage(
  form: TourFormState,
  meta: TourMetaOf,
  providers: NamedRef[],
): { value: string | null; locked: boolean } {
  const effectiveProviderName = form.provider_id
    ? (providers.find((p) => p.id === form.provider_id)?.name ??
      meta.providerName ??
      null)
    : null;
  const locked = isVisolumeProvider(effectiveProviderName);
  return {
    locked,
    value: locked ? VISOLUME_LANGUAGE : (form.language ?? meta.language ?? null),
  };
}
