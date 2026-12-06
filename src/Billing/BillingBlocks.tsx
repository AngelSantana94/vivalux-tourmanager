import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

// ─── FORMATEADORES ────────────────────────────────────────────────────────────

// Los importes enteros salen sin decimales ("12.345 €"); si hay céntimos
// (p. ej. 1,65 €) se muestran los dos decimales.
export function formatEuro(n: number, locale = "es-ES"): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(n);
}

export function formatEuroOrDash(n: number | null, locale = "es-ES"): string {
  return n === null ? "—" : formatEuro(n, locale);
}

// "2026-10" → "octubre de 2026"
export function formatMonth(m: string, locale = "es-ES"): string {
  const [y, mon] = m.split("-");
  return new Date(parseInt(y), parseInt(mon) - 1, 1).toLocaleDateString(
    locale,
    { month: "long", year: "numeric" },
  );
}

// Últimos 12 meses, el más reciente primero: ["2026-10", "2026-09", ...]
export function generateMonths(): string[] {
  const months: string[] = [];
  const now = new Date();
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
    );
  }
  return months;
}

// "2026-09-04" → "4 sept 2026"
export function formatEntryDate(dateStr: string, locale = "es-ES"): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d)
    .toLocaleDateString(locale, {
      day: "numeric",
      month: "short",
      year: "numeric",
    })
    .replace(/\.$/, "")
    .replace(/\. /, " ");
}

// ─── CLASES DE TABLA ──────────────────────────────────────────────────────────
export const THEAD_ROW = "border-b border-base-content/10 bg-base-200/50";

export const TH_LEFT =
  "whitespace-nowrap px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-base-content/50 sm:px-4";
export const TH_RIGHT =
  "whitespace-nowrap px-3 py-2.5 text-right text-[11px] font-bold uppercase tracking-wider text-base-content/50 sm:px-4";

export const TD = "px-3 py-3 sm:px-4";
// Columnas de importes: alineadas a la derecha y con cifras de ancho fijo.
export const TD_NUM =
  "px-3 py-3 text-right tabular-nums whitespace-nowrap sm:px-4";

export const TR_BODY =
  "border-b border-base-content/5 last:border-b-0 hover:bg-base-content/[0.02]";
export const TR_TOTAL =
  "border-t-2 border-base-content/10 bg-base-200/40 font-bold";

// ─── TARJETA DE SECCIÓN ───────────────────────────────────────────────────────
// Contenedor común de las tablas: cabecera con título (y acción opcional) y el
// contenido pegado a los bordes para que las tablas lleguen de lado a lado.
export function SectionCard({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-base-content/10 bg-base-100 shadow-sm [html[data-theme='light']_&]:bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-base-content/10 px-4 py-3 sm:px-5 sm:py-4">
        <div className="min-w-0">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.12em] text-base-content/60 sm:text-xs">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-0.5 text-xs text-base-content/40">{subtitle}</p>
          )}
        </div>
        {action}
      </div>

      {children}
    </section>
  );
}

// ─── KPI CARD ─────────────────────────────────────────────────────────────────

// El tamaño del número baja según los caracteres que tenga, para que cifras de
// cinco o seis dígitos nunca se salgan de la tarjeta en móvil. Las clases van
// escritas enteras para que Tailwind las detecte.
function valueSize(length: number): string {
  if (length <= 7) return "text-2xl sm:text-3xl";
  if (length <= 9) return "text-xl sm:text-2xl lg:text-3xl";
  if (length <= 11) return "text-lg sm:text-xl lg:text-2xl";
  return "text-base sm:text-lg lg:text-xl";
}

export function KPICard({
  label,
  value,
  sub,
  icon: Icon,
  className = "",
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon: LucideIcon;
  /** Para colocar la tarjeta en la rejilla (p. ej. "col-span-2"). */
  className?: string;
}) {
  return (
    <div
      className={`flex min-w-0 flex-col gap-3 rounded-2xl border border-base-content/10 bg-base-100 p-4 shadow-sm sm:p-5 [html[data-theme='light']_&]:bg-white ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[11px] font-bold uppercase tracking-[0.12em] text-base-content/50">
          {label}
        </span>

        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary sm:h-9 sm:w-9">
          <Icon size={17} />
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-1">
        <span
          className={`whitespace-nowrap font-black leading-none tracking-tight tabular-nums ${valueSize(
            String(value).length,
          )}`}
        >
          {value}
        </span>

        {sub && (
          <span className="text-[11px] leading-snug text-base-content/45">
            {sub}
          </span>
        )}
      </div>
    </div>
  );
}