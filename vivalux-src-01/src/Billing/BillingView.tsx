import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, Users, Wrench } from "lucide-react";
import {
  fetchBillingGuides,
  fetchBillingViewer,
  type BillingGuideOption,
  type BillingViewer,
} from "./Services/Billing.adapter";
import { formatMonth, generateMonths } from "./BillingBlocks";
import AdminBilling from "./AdminBilling";
import GuideBilling from "./GuideBilling";
import ExportExcelButton from "./ExportExcelButton";
import { setOperatorRates } from "./BillingRules";
import { fetchRateEntries } from "./Services/BillingRates.adapter";

// ─── MANTENIMIENTO ────────────────────────────────────────────────────────────
// true  = todos (guías y admin) ven el cartel de mantenimiento. No se monta el
//         contenido de facturación, así que tampoco se hace ninguna consulta.
// false = la sección funciona con normalidad.
// Ahora: cartel en producción, facturación visible en desarrollo. Cuando quieras
// abrirla a los guías, cámbialo a `false`.
const BILLING_UNDER_MAINTENANCE = false;

const ORANGE_GRADIENT = "linear-gradient(135deg, #ff6b35, #f59e0b)";

function BillingMaintenance() {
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

// ─── PESTAÑAS DE LA ADMIN ─────────────────────────────────────────────────────
type AdminTab = "general" | "guides";

const TAB_BASE =
  "flex-1 whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-bold transition-all active:scale-95 sm:flex-none";
const TAB_ACTIVE = "bg-primary text-primary-content shadow-sm";
const TAB_IDLE = "text-base-content/50 hover:text-base-content";

// La lista de guías solo se pide cuando la admin abre la pestaña de guías.
function useBillingGuides(enabled: boolean) {
  const { t } = useTranslation("billing");
  const [guides, setGuides] = useState<BillingGuideOption[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!enabled || guides !== null) return;
    let cancelled = false;

    fetchBillingGuides()
      .then((result) => {
        if (!cancelled) setGuides(result);
      })
      .catch((err) => {
        console.error("Error cargando la lista de guías:", err);
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : t("guidePicker.loadError", {
                  defaultValue: "No se pudo cargar la lista de guías.",
                }),
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, guides, reloadKey, t]);

  return {
    guides,
    error,
    retry: () => {
      setError(null);
      setReloadKey((k) => k + 1);
    },
  };
}

// BillingContent es solo vista: elige el mes y decide qué ve cada rol. Los
// números salen de BillingRules.ts y cada vista tiene su propio archivo
// (AdminBilling, GuideBilling).
//   · Admin: pestaña "Facturación general" y pestaña "Facturación guías", donde
//     elige un guía y ve su facturación (la misma vista que ve el propio guía).
//   · Guía: solo la suya.
function BillingContent() {
  const { t } = useTranslation("billing");
  const months = useMemo(() => generateMonths(), []);
  const [month, setMonth] = useState(months[0]);

  const [viewer, setViewer] = useState<BillingViewer | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [tab, setTab] = useState<AdminTab>("general");
  const [selectedGuideId, setSelectedGuideId] = useState("");

  const guidesList = useBillingGuides(
    viewer?.isAdmin === true && tab === "guides",
  );

  const [ratesReady, setRatesReady] = useState(false);
  const [ratesError, setRatesError] = useState<string | null>(null);
  const [ratesReload, setRatesReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setRatesError(null);

    fetchRateEntries()
      .then((entries) => {
        if (cancelled) return;
        setOperatorRates(entries);
        setRatesReady(true);
      })
      .catch((err) => {
        console.error("Error cargando las tarifas:", err);
        if (!cancelled) {
          setRatesError(
            err instanceof Error
              ? err.message
              : "No se pudieron cargar las tarifas.",
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [ratesReload]);

  useEffect(() => {
    let cancelled = false;

    fetchBillingViewer()
      .then((result) => {
        if (!cancelled) setViewer(result);
      })
      .catch((err) => {
        console.error("Error identificando al usuario:", err);
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : t("errors.loadProfile"),
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [t]);

  if (error) {
    return (
      <div className="flex items-center justify-center h-64 px-4">
        <span className="text-sm text-error text-center">{error}</span>
      </div>
    );
  }

  if (ratesError) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-3 px-4">
        <span className="text-center text-sm text-error">{ratesError}</span>
        <button
          type="button"
          onClick={() => setRatesReload((n) => n + 1)}
          className="btn btn-sm btn-ghost"
        >
          {t("guidePicker.retry", { defaultValue: "Reintentar" })}
        </button>
      </div>
    );
  }

  if (!viewer || !ratesReady) {
    return (
      <div className="flex items-center justify-center h-64 gap-3 opacity-30">
        <span className="loading loading-spinner loading-sm" />
        <span className="text-sm">{t("loading.loading")}</span>
      </div>
    );
  }

  const subtitle = viewer.isAdmin
    ? tab === "guides"
      ? t("header.byGuide", { defaultValue: "Facturación por guía" })
      : t("header.overview")
    : t("header.yourBilling");

  return (
    <div className="flex flex-col gap-4 sm:gap-6 p-0 lg:p-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight">
            {t("header.title")}
          </h1>
          <p className="text-xs opacity-40 mt-0.5">{subtitle}</p>
        </div>

        {/* Selector de mes (compartido por todas las vistas) */}
        <div className="relative">
          <select
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="select select-sm bg-base-200 border-none pr-8 appearance-none capitalize"
          >
            {months.map((m) => (
              <option key={m} value={m}>
                {formatMonth(m)}
              </option>
            ))}
          </select>
          <ChevronDown
            size={13}
            className="absolute right-3 top-1/2 -translate-y-1/2 opacity-40 pointer-events-none"
          />
        </div>
      </div>

      {viewer.isAdmin ? (
        <>
          {/* Pestañas */}
          <div className="inline-flex w-full rounded-full bg-base-200 p-1 sm:w-auto sm:self-start">
            <button
              type="button"
              onClick={() => setTab("general")}
              aria-pressed={tab === "general"}
              className={`${TAB_BASE} ${tab === "general" ? TAB_ACTIVE : TAB_IDLE}`}
            >
              {t("tabs.general", { defaultValue: "Facturación general" })}
            </button>
            <button
              type="button"
              onClick={() => setTab("guides")}
              aria-pressed={tab === "guides"}
              className={`${TAB_BASE} ${tab === "guides" ? TAB_ACTIVE : TAB_IDLE}`}
            >
              {t("tabs.guides", { defaultValue: "Facturación guías" })}
            </button>
          </div>

          {tab === "general" ? (
            <AdminBilling month={month} />
          ) : (
            <div className="flex flex-col gap-4 sm:gap-6">
              {/* Selector de guía */}
              <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                <label
                  htmlFor="billing-guide"
                  className="text-[11px] font-bold uppercase tracking-[0.12em] text-base-content/50"
                >
                  {t("guidePicker.label", { defaultValue: "Guía" })}
                </label>

                <div className="relative w-full sm:w-80">
                  <select
                    id="billing-guide"
                    value={selectedGuideId}
                    onChange={(e) => setSelectedGuideId(e.target.value)}
                    disabled={!guidesList.guides}
                    className="select select-sm w-full appearance-none border-none bg-base-200 pr-8"
                  >
                    <option value="">
                      {guidesList.guides
                        ? t("guidePicker.placeholder", {
                            defaultValue: "Elige un guía",
                          })
                        : t("guidePicker.loading", {
                            defaultValue: "Cargando guías...",
                          })}
                    </option>
                    {(guidesList.guides ?? []).map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={13}
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 opacity-40"
                  />
                </div>

                <ExportExcelButton
                  month={month}
                  guideId={selectedGuideId}
                  guideName={
                    guidesList.guides?.find((g) => g.id === selectedGuideId)
                      ?.name
                  }
                  disabled={!selectedGuideId}
                />
              </div>

              {guidesList.error && (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-error/20 bg-error/5 px-3 py-3 text-xs text-error">
                  <span>{guidesList.error}</span>
                  <button
                    type="button"
                    onClick={guidesList.retry}
                    className="btn btn-xs btn-ghost text-error"
                  >
                    {t("guidePicker.retry", { defaultValue: "Reintentar" })}
                  </button>
                </div>
              )}

              {selectedGuideId ? (
                <GuideBilling month={month} guideId={selectedGuideId} />
              ) : (
                !guidesList.error && (
                  <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-base-content/15 px-4 py-12 text-center text-base-content/40">
                    <Users size={28} />
                    <span className="text-sm">
                      {guidesList.guides && guidesList.guides.length === 0
                        ? t("guidePicker.empty", {
                            defaultValue: "Aún no hay guías.",
                          })
                        : t("guidePicker.choose", {
                            defaultValue:
                              "Elige un guía para ver su facturación.",
                          })}
                    </span>
                  </div>
                )
              )}
            </div>
          )}
        </>
      ) : viewer.guideId ? (
        <>
          <div className="flex">
            <ExportExcelButton month={month} guideId={viewer.guideId} />
          </div>
          <GuideBilling month={month} guideId={viewer.guideId} />
        </>
      ) : (
        <div className="flex items-center justify-center h-40 px-4">
          <span className="text-sm text-error text-center">
            {t("errors.guideProfileNotFound")}
          </span>
        </div>
      )}
    </div>
  );
}

export default function BillingView() {
  return BILLING_UNDER_MAINTENANCE ? (
    <BillingMaintenance />
  ) : (
    <BillingContent />
  );
}
