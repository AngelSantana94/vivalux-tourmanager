import { useMemo, useRef, useState } from "react";
import {
  confirmPdfTours,
  previewPdfTours,
  readPdfTours,
} from "../../services/pdfTours.adapter";
import type {
  PdfConfirmResult,
  PdfPreview,
  PdfPreviewRow,
  PdfReadResult,
  PdfSettings,
  PdfTour,
} from "../../services/pdfTours.types";
import { errText, fileToBase64 } from "../helpers";
import {
  ACCEPTED_MIME,
  DEFAULT_LANGUAGE,
  DEFAULT_OPERATOR,
  MAX_FILE_MB,
} from "./constants";
import { blankTour, isEdited } from "./helpers";
import type { Item, PickedFile, Step } from "./types";

// ─── ESTADO Y ACCIONES DEL MODAL "AÑADIR TOUR DESDE PDF" ────────────────────
// Pasos: elegir archivo → leerlo con IA → comprobar → vista previa (editable)
// → guardar. Cada edición vuelve a pedir la vista previa a la edge, que
// recalcula IDs, estados y cambios; así no se duplica su lógica aquí.
export function usePdfImport() {
  const reqRef = useRef(0); // descarta respuestas de vistas previas antiguas

  const [step, setStep] = useState<Step>("pick");
  const [file, setFile] = useState<PickedFile | null>(null);
  const [read, setRead] = useState<PdfReadResult | null>(null);
  const [fileCode, setFileCode] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [preview, setPreview] = useState<PdfPreview | null>(null);
  const [confirmResult, setConfirmResult] = useState<PdfConfirmResult | null>(
    null,
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);

  // Agenda de Bruselas por defecto; Brujas es una opción.
  const [settings, setSettings] = useState<PdfSettings>({
    operator: DEFAULT_OPERATOR,
    sheet: "bruselas",
    language: DEFAULT_LANGUAGE,
  });

  const busy = step === "reading" || step === "checking" || step === "saving";
  const inPreview = step === "preview" || step === "saving";

  async function handleFile(f: File | null) {
    if (!f) return;
    if (f.size > MAX_FILE_MB * 1024 * 1024) {
      setErrorMsg(`El archivo supera los ${MAX_FILE_MB} MB.`);
      return;
    }
    const mime =
      f.type ||
      (f.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "");
    if (!ACCEPTED_MIME.includes(mime)) {
      setErrorMsg("Formato no admitido. Usa PDF, PNG, JPG o WEBP.");
      return;
    }
    try {
      const base64 = await fileToBase64(f);
      setFile({
        name: f.name,
        mime,
        size: f.size,
        base64,
        imageUrl: mime.startsWith("image/")
          ? `data:${mime};base64,${base64}`
          : null,
      });
      setRead(null);
      setItems([]);
      setPreview(null);
      setFileCode("");
      setErrorMsg(null);
      setStep("ready");
    } catch (err) {
      setErrorMsg(errText(err, "No pude leer el archivo."));
    }
  }

  function reset() {
    reqRef.current++;
    setFile(null);
    setRead(null);
    setItems([]);
    setPreview(null);
    setFileCode("");
    setErrorMsg(null);
    setEditingIndex(null);
    setRefreshing(false);
    setStep("pick");
  }

  const toPayload = (list: Item[]): PdfTour[] => list.map((i) => i.cur);

  // Vuelve a pedir la vista previa con los tours ya editados.
  async function refresh(next: Item[], s: PdfSettings = settings) {
    const id = ++reqRef.current;
    setRefreshing(true);
    setErrorMsg(null);
    try {
      const p = await previewPdfTours(toPayload(next), s);
      if (id === reqRef.current) setPreview(p);
    } catch (err) {
      if (id === reqRef.current) {
        setErrorMsg(errText(err, "Error actualizando la vista previa."));
      }
    } finally {
      if (id === reqRef.current) setRefreshing(false);
    }
  }

  async function handleContinue() {
    if (!file) return;
    setErrorMsg(null);
    try {
      setStep("reading");
      const r = await readPdfTours(file.base64, file.mime);
      setRead(r);
      setFileCode(r.file_code ?? "");
      setItems(r.tours.map((t) => ({ cur: t, orig: t })));

      setStep("checking");
      setPreview(await previewPdfTours(r.tours, settings));
      setStep("preview");
    } catch (err) {
      setErrorMsg(errText(err, "Error leyendo el documento."));
      setStep("error");
    }
  }

  async function handleConfirm() {
    setStep("saving");
    setErrorMsg(null);
    try {
      setConfirmResult(await confirmPdfTours(toPayload(items), settings));
      setStep("done");
      // El calendario se refresca solo por Realtime (useSupabaseEvents).
    } catch (err) {
      setErrorMsg(errText(err, "Error guardando los tours."));
      setStep("error");
    }
  }

  // ── Ediciones ──
  function updateItems(next: Item[]) {
    setItems(next);
    setEditingIndex(null);
    void refresh(next);
  }
  const saveEdit = (i: number, cur: PdfTour) =>
    updateItems(items.map((it, k) => (k === i ? { ...it, cur } : it)));
  const restoreEdit = (i: number) =>
    updateItems(items.map((it, k) => (k === i ? { ...it, cur: it.orig } : it)));
  const removeRow = (i: number) => updateItems(items.filter((_, k) => k !== i));

  // Por si la IA se dejó un día: se añade uno vacío y se abre para rellenarlo.
  function addDay() {
    const t = blankTour();
    setItems((cur) => [...cur, { cur: t, orig: t }]);
    setEditingIndex(items.length);
  }

  // Si la IA leyó mal el expediente, se corrige aquí y se reescriben los IDs
  // (código + S1, S2… en orden de fecha).
  function applyFileCode() {
    const code = fileCode.trim().replace(/\s+/g, "");
    if (!code) return;
    const order = items
      .map((it, i) => ({ i, d: it.cur.date ?? "9999" }))
      .sort((a, b) => a.d.localeCompare(b.d) || a.i - b.i);
    const rank = new Map(order.map((o, n) => [o.i, n + 1]));
    updateItems(
      items.map((it, i) => ({
        ...it,
        cur: { ...it.cur, service_id: `${code}S${rank.get(i)}` },
      })),
    );
  }

  // ── Derivados ──
  const newLeaderNames = useMemo(
    () => new Set((preview?.newLeaders ?? []).map((n) => n.toLowerCase())),
    [preview],
  );

  // Los días de la vista previa agrupados por fecha, de más antiguo a más nuevo.
  const groups = useMemo(() => {
    const map = new Map<string, PdfPreviewRow[]>();
    for (const r of preview?.rows ?? []) {
      map.set(r.date, [...(map.get(r.date) ?? []), r]);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [preview]);

  const writes =
    (preview?.summary.toInsert ?? 0) +
    (preview?.summary.toUpdate ?? 0) +
    (preview?.summary.toFill ?? 0);
  const editedCount = items.filter(isEdited).length;
  const canConfirm = inPreview && writes > 0 && !refreshing;

  const title =
    step === "done"
      ? "Tours guardados"
      : inPreview && preview
        ? `Se han leído ${items.length} día${items.length !== 1 ? "s" : ""}`
        : "Añadir tour desde PDF";

  const showFile =
    !!file &&
    (step === "ready" ||
      step === "reading" ||
      step === "checking" ||
      step === "error");

  const editingItem = editingIndex !== null ? items[editingIndex] : undefined;

  return {
    step,
    file,
    read,
    fileCode,
    setFileCode,
    items,
    preview,
    confirmResult,
    errorMsg,
    refreshing,
    editingIndex,
    setEditingIndex,
    editingItem,
    settings,
    setSettings,
    busy,
    inPreview,
    showFile,
    title,
    groups,
    newLeaderNames,
    editedCount,
    canConfirm,
    handleFile,
    reset,
    refresh,
    handleContinue,
    handleConfirm,
    saveEdit,
    restoreEdit,
    removeRow,
    addDay,
    applyFileCode,
  };
}
