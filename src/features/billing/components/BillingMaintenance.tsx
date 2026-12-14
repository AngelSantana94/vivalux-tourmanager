import { Wrench } from "lucide-react";
import { useTranslation } from "react-i18next";

const ORANGE_GRADIENT = "linear-gradient(135deg, #ff6b35, #f59e0b)";

// Cartel que sustituye a la facturación mientras está en mantenimiento.
export default function BillingMaintenance() {
  const { t } = useTranslation("billing");
  return (
    <div className="flex flex-col gap-6 p-0 lg:p-4">
      <h1 className="px-3 text-2xl font-black tracking-tight lg:px-0">
        {t("header.title")}
      </h1>

      <div className="mx-auto w-full max-w-xl px-3 lg:px-0">
        <div
          className="relative overflow-hidden rounded-3xl p-6 text-center text-white shadow-lg shadow-orange-200/60 sm:p-10"
          style={{ background: ORANGE_GRADIENT }}
        >
          <div
            aria-hidden
            className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-white/20 blur-2xl"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute -bottom-12 -left-12 h-40 w-40 rounded-full bg-white/10 blur-2xl"
          />

          <div className="relative flex flex-col items-center gap-4">
            <div
              aria-hidden
              className="flex items-end gap-3 text-5xl sm:text-6xl"
            >
              <span className="motion-safe:animate-bounce">🚧</span>
              <span className="motion-safe:animate-spin [animation-duration:6s]">
                ⚙️
              </span>
            </div>

            <h2 className="text-2xl font-black tracking-tight sm:text-3xl">
              {t("maintenance.title", {
                defaultValue: "¡Estamos de obras!",
              })}
            </h2>

            <p className="max-w-md text-sm font-medium leading-relaxed text-white/90 sm:text-base">
              {t("maintenance.body", {
                defaultValue:
                  "Nuestros duendes de las cuentas están afinando la calculadora para que cada euro caiga donde debe. Mientras tanto se han tomado un cafelito ☕ y vuelven enseguida.",
              })}
            </p>

            <span className="inline-flex items-center gap-2 rounded-full bg-white/20 px-4 py-1.5 text-xs font-bold uppercase tracking-widest">
              <Wrench size={14} />
              {t("maintenance.badge", {
                defaultValue: "En mantenimiento hasta nuevo aviso",
              })}
            </span>
          </div>
        </div>

        <p className="mt-4 text-center text-xs text-base-content/40">
          {t("maintenance.note", {
            defaultValue:
              "El resto de la app funciona con normalidad. ¡Gracias por la paciencia!",
          })}
        </p>
      </div>
    </div>
  );
}
