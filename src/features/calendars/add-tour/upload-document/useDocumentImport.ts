import { useMemo, useRef, useState } from "react";
import {
  addDocumentLeaders,
  confirmDocument,
  previewDocument,
  previewDocumentRows,
} from "../../services/documentTours.adapter";
import type {
  DocumentAgenda,
  DocumentConfirmSummary,
  DocumentNewLeader,
  DocumentPlanRow,
  DocumentRow,
} from "../../services/documentTours.types";
import { errText, fileToBase64 } from "../helpers";
import { isEdited } from "./helpers";
import type { Item, SheetState, Step } from "./types";

// ─── ESTADO Y ACCIONES DEL MODAL "CARGAR DOCUMENTO" ─────────────────────────
// Se sube un Excel (una pestaña = una hoja), se ve la vista previa de cada
// hoja y se pueden editar las filas, añadir tour leaders nuevos o cambiar de
// agenda. Cada cambio vuelve a pedir la vista previa a la edge, que recalcula
// IDs, estados y avisos; así no se duplica su lógica aquí.
export function useDocumentImport() {
  const reqRef = useRef<Record<string, number>>({}); // descarta respuestas viejas
  const pendingRef = useRef(0); // peticiones de vista previa en curso

  const [step, setStep] = useState<Step>("pick");
  const [file, setFile] = useState<File | null>(null);
  const [agenda, setAgenda] = useState<DocumentAgenda>("brujas");
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [sheets, setSheets] = useState<Record<string, SheetState>>({});
  const [selectedSheet, setSelectedSheet] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [confirmSummary, setConfirmSummary] =
    useState<DocumentConfirmSummary | null>(null);

  const current = sheets[selectedSheet];
  const items = current?.items ?? [];
  const result = current?.result;

  async function handleFile(f: File | null) {
    setFile(f);
    if (!f) return;

    setStep("loading");
    setErrorMsg(null);
    try {
      const b64 = await fileToBase64(f);
      const data = await previewDocument(b64, agenda);

      const names = data.sheetNames ?? [];
      const next: Record<string, SheetState> = {};
      for (const name of names) {
        const r = data.results?.[name];
        if (!r) continue;
        const rows = r.rows ?? [];
        next[name] = {
          items: rows.map((row) => ({ cur: row, orig: row })),
          result: {
            ...r,
            rows,
            sample: r.sample ?? [],
            blockedMonths: r.blockedMonths ?? [],
            newLeaders: r.newLeaders ?? [],
            skipped: r.skipped ?? [],
            missingColumns: r.missingColumns ?? [],
          },
        };
      }
      setSheetNames(names);
      setSheets(next);
      setSelectedSheet(names[0] ?? "");
      setStep("preview");
    } catch (err) {
      setErrorMsg(errText(err, "Error leyendo el archivo."));
      setStep("error");
    }
  }

  // Vuelve a pedir la vista previa con las filas ya editadas.
  // `ag` permite recalcular con una agenda recién elegida (el estado aún no
  // se ha actualizado en ese momento).
  async function refresh(
    sheet: string,
    nextItems: Item[],
    ag: DocumentAgenda = agenda,
  ) {
    const id = (reqRef.current[sheet] = (reqRef.current[sheet] ?? 0) + 1);
    pendingRef.current += 1;
    setRefreshing(true);
    setErrorMsg(null);
    try {
      const r = await previewDocumentRows(
        nextItems.map((i) => i.cur),
        ag,
      );
      if (reqRef.current[sheet] !== id) return;
      setSheets((prev) => ({
        ...prev,
        [sheet]: {
          items: prev[sheet]?.items ?? nextItems,
          result: {
            ...r,
            rows: prev[sheet]?.result.rows ?? [],
            sample: r.sample ?? [],
            blockedMonths: r.blockedMonths ?? [],
            newLeaders: r.newLeaders ?? [],
            skipped: prev[sheet]?.result.skipped ?? [],
            missingColumns: prev[sheet]?.result.missingColumns ?? [],
            format: prev[sheet]?.result.format,
          },
        },
      }));
    } catch (err) {
      if (reqRef.current[sheet] === id) {
        setErrorMsg(errText(err, "Error actualizando la vista previa."));
      }
    } finally {
      pendingRef.current -= 1;
      if (pendingRef.current <= 0) {
        pendingRef.current = 0;
        setRefreshing(false);
      }
    }
  }

  // Cambiar de agenda en la vista previa: cambian las pestañas que existen y
  // a qué Sheet va cada tour, así que se recalculan todas las hojas.
  function changeAgenda(next: DocumentAgenda) {
    if (next === agenda) return;
    setAgenda(next);
    setEditingIndex(null);
    if (step !== "preview") return;
    for (const name of sheetNames) {
      const s = sheets[name];
      if (s && s.items.length) void refresh(name, s.items, next);
    }
  }

  function selectSheet(name: string) {
    setSelectedSheet(name);
    setEditingIndex(null);
  }

  // ── Ediciones ──
  function updateItems(next: Item[]) {
    setSheets((prev) => ({
      ...prev,
      [selectedSheet]: { ...prev[selectedSheet], items: next },
    }));
    setEditingIndex(null);
    void refresh(selectedSheet, next);
  }
  const saveEdit = (i: number, cur: DocumentRow) =>
    updateItems(items.map((it, k) => (k === i ? { ...it, cur } : it)));
  const restoreEdit = (i: number) =>
    updateItems(items.map((it, k) => (k === i ? { ...it, cur: it.orig } : it)));
  const removeRow = (i: number) => updateItems(items.filter((_, k) => k !== i));

  // "Usar «Kali»": cambia el tour leader de todas las filas afectadas.
  function applySimilar(leader: DocumentNewLeader, name: string) {
    const rows = new Set(leader.rows);
    updateItems(
      items.map((it, k) =>
        rows.has(k) ? { ...it, cur: { ...it.cur, leader: name } } : it,
      ),
    );
  }

  async function addLeaders(list: DocumentNewLeader[]) {
    setAdding(true);
    setErrorMsg(null);
    try {
      await addDocumentLeaders(list);
      await refresh(selectedSheet, items);
    } catch (err) {
      setErrorMsg(errText(err, "No pude añadir el tour leader."));
    } finally {
      setAdding(false);
    }
  }

  async function handleConfirm() {
    if (!current) return;
    setStep("confirming");
    setErrorMsg(null);
    try {
      setConfirmSummary(
        await confirmDocument(
          items.map((i) => i.cur),
          agenda,
        ),
      );
      setStep("done");
      // No hace falta refrescar el calendario a mano: la suscripción Realtime
      // que ya tiene useSupabaseEvents recoge los tours nuevos sola.
    } catch (err) {
      setErrorMsg(errText(err, "Error guardando los tours."));
      setStep("error");
    }
  }

  // ── Derivados ──
  const pendingLeaders = result?.newLeaders ?? [];
  // Filas cuyo tour leader es nuevo (para marcarlas "Guía nuevo").
  const newLeaderRows = useMemo(
    () => new Set(pendingLeaders.flatMap((l) => l.rows)),
    [pendingLeaders],
  );
  // Los tours de la vista previa agrupados por fecha, de más antiguo a más nuevo.
  const groups = useMemo(() => {
    const map = new Map<string, DocumentPlanRow[]>();
    for (const r of result?.sample ?? []) {
      map.set(r.date, [...(map.get(r.date) ?? []), r]);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [result]);

  const count = result?.sample.length ?? 0;
  const editedCount = items.filter(isEdited).length;
  const canConfirm =
    step === "preview" &&
    !!result &&
    !result.error &&
    count > 0 &&
    !refreshing &&
    !adding &&
    pendingLeaders.length === 0;

  const editingItem = editingIndex !== null ? items[editingIndex] : undefined;
  const busy = step === "loading" || step === "confirming";
  const wide = step === "preview";

  const title =
    step === "preview" && result && !result.error
      ? `Se han cargado ${count} tour${count !== 1 ? "s" : ""}`
      : step === "done"
        ? "Tours guardados"
        : "Cargar documento";

  return {
    step,
    file,
    agenda,
    sheetNames,
    sheets,
    selectedSheet,
    errorMsg,
    refreshing,
    adding,
    editingIndex,
    setEditingIndex,
    editingItem,
    confirmSummary,
    items,
    result,
    pendingLeaders,
    newLeaderRows,
    groups,
    editedCount,
    canConfirm,
    busy,
    wide,
    title,
    handleFile,
    changeAgenda,
    selectSheet,
    saveEdit,
    restoreEdit,
    removeRow,
    applySimilar,
    addLeaders,
    handleConfirm,
  };
}
