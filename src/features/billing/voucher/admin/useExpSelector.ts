import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  fetchToursOfDay,
  type TourOpcion,
} from "../../services/adminVoucher.adapter";

// Cabecera EXP = service_id del tour. Dos modos: elegir el tour (primero el día,
// luego el tour de ese día) o escribir el EXP a mano. `exp` es siempre el valor
// final que viaja al PDF.
export function useExpSelector(isAdmin: boolean) {
  const { t } = useTranslation("billing");

  const [exp, setExp] = useState("");
  const [expModo, setExpModo] = useState<"tour" | "manual">("tour");
  const [expFecha, setExpFecha] = useState("");
  const [toursDia, setToursDia] = useState<TourOpcion[]>([]);
  const [tourSel, setTourSel] = useState("");
  const [cargandoTours, setCargandoTours] = useState(false);
  const [errorTours, setErrorTours] = useState<string | null>(null);

  // Tours del día elegido en el calendario.
  useEffect(() => {
    if (!isAdmin || expModo !== "tour" || !expFecha) {
      setToursDia([]);
      return;
    }

    let cancelled = false;

    setCargandoTours(true);
    setErrorTours(null);

    fetchToursOfDay(expFecha)
      .then((opciones) => {
        if (!cancelled) setToursDia(opciones);
      })
      .catch(() => {
        if (cancelled) return;
        setToursDia([]);
        setErrorTours(t("vouchers.messages.toursLoadError"));
      })
      .finally(() => {
        if (!cancelled) setCargandoTours(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isAdmin, expModo, expFecha, t]);

  const cambiarExpModo = (modo: "tour" | "manual") => {
    setExpModo(modo);
    setExp("");
    setTourSel("");
  };

  const cambiarExpFecha = (fecha: string) => {
    setExpFecha(fecha);
    setTourSel("");
    setExp("");
  };

  const elegirTour = (id: string) => {
    setTourSel(id);
    const tour = toursDia.find((td) => td.id === id);
    setExp(tour?.service_id ?? "");
  };

  // Vacía la selección (después de generar un voucher).
  const reset = () => {
    setExp("");
    setExpFecha("");
    setTourSel("");
  };

  return {
    exp,
    setExp,
    expModo,
    expFecha,
    toursDia,
    tourSel,
    cargandoTours,
    errorTours,
    cambiarExpModo,
    cambiarExpFecha,
    elegirTour,
    reset,
  };
}
