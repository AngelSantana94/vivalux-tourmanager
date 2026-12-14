import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  fetchBillingGuides,
  type BillingGuideOption,
} from "../../../shared/domain/billing";

// La lista de guías solo se pide cuando la admin abre la pestaña de guías.
export function useBillingGuides(enabled: boolean) {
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
