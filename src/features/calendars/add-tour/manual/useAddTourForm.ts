// Estado y acciones del modal "Añadir tour".
import { useEffect, useMemo, useState } from "react";
import {
  VISOLUME_LANGUAGE,
  isVisolumeProvider,
} from "../../../../shared/domain/tours";
import type { RefItem, SheetChoice } from "../../services/quickCreate.types";
import {
  emptyForm,
  isBespoke,
  isClub60,
  sheetDefaults,
  syncFunctionFor,
} from "./helpers";
import { saveTour } from "./saveTour";
import { useTourLists } from "./useTourLists";
import { useTourOptions } from "./useTourOptions";
import type { FormState } from "./types";

export function useAddTourForm({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated?: () => void;
}) {
  const lists = useTourLists(open);
  const { providers, leaders, loadingLists } = lists;

  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState<FormState>(emptyForm);

  useEffect(() => {
    if (!open) return;

    setForm(emptyForm());
  }, [open]);

  const {
    selectedProviderId,
    operatorOptions,
    leaderOptions,
    tourTypeOptions,
  } = useTourOptions(lists, form);

  // Aviso bajo el campo Proveedor: qué pasará con el Sheet al guardar.
  const providerHint = useMemo(() => {
    const name = form.provider_name.trim();
    if (!name) return null;

    const isNew = !selectedProviderId;
    const hasSheet = syncFunctionFor(name) !== null;

    if (hasSheet && isBespoke(name)) {
      return `El tour se añadirá a ${sheetDefaults(form.sheet).label}.`;
    }

    if (hasSheet) {
      return "El tour se añadirá también al Sheet de este proveedor.";
    }

    return isNew
      ? "Proveedor nuevo: se creará al guardar. No tiene Sheet, el tour solo se guardará en la app."
      : "Este proveedor no tiene Sheet asociado: el tour solo se guardará en la app.";
  }, [form.provider_name, form.sheet, selectedProviderId]);

  const isClub60Tour = isClub60(form.tour_type);

  // Bespoke elige agenda; los demás proveedores no.
  const choosesSheet = isBespoke(form.provider_name);
  const isBruselas = choosesSheet && form.sheet === "bruselas";

  // Visolume: idioma siempre Español y no editable (la BD también lo fuerza).
  const languageLocked = isVisolumeProvider(form.provider_name);
  const languageValue = languageLocked ? VISOLUME_LANGUAGE : form.language;

  // Al cambiar de agenda, ciudad y punto de encuentro pasan a los valores por
  // defecto de la nueva agenda, pero solo si seguían con los de la anterior
  // (lo que la admin ya haya escrito a mano no se toca).
  function changeSheet(next: SheetChoice) {
    setForm((current) => {
      const prev = sheetDefaults(current.sheet);
      const nx = sheetDefaults(next);

      return {
        ...current,
        sheet: next,
        city: current.city.trim() === prev.city ? nx.city : current.city,
        meeting_point:
          current.meeting_point.trim() === prev.meeting
            ? nx.meeting
            : current.meeting_point,
      };
    });
  }

  function selectLeader(item: RefItem) {
    const leader = leaders.find((l) => l.id === item.id);

    setForm((current) => ({
      ...current,
      tour_leader_id: item.id,
      tour_leader_name: item.name,
      tour_leader_phone: leader?.phone ?? "",
    }));
  }

  async function handleSave() {
    if (saving) return;

    setSaving(true);

    try {
      const sheetProblem = await saveTour(form, lists);

      if (sheetProblem) {
        alert(
          "El tour se creó, pero no se pudo añadir al Sheet: " + sheetProblem,
        );
      }

      onCreated?.();
      onClose();
    } catch (error) {
      console.error(error);

      alert(
        error instanceof Error ? error.message : "No se pudo crear el tour.",
      );
    } finally {
      setSaving(false);
    }
  }

  function changePax(delta: number) {
    setForm((current) => ({
      ...current,
      pax: Math.max(0, current.pax + delta),
    }));
  }

  return {
    form,
    setForm,
    providers,
    loadingLists,
    saving,
    providerHint,
    operatorOptions,
    leaderOptions,
    tourTypeOptions,
    isClub60Tour,
    choosesSheet,
    isBruselas,
    languageLocked,
    languageValue,
    changeSheet,
    changePax,
    selectLeader,
    handleSave,
  };
}

export type AddTourForm = ReturnType<typeof useAddTourForm>;
