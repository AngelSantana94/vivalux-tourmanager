import { useMemo, useRef, useState } from "react";
import {
  addPhotoLeaders,
  confirmPhotoTours,
  previewPhotoTours,
  readToursFromImage,
} from "../../services/tourPhoto.adapter";
import type {
  PhotoConfirmResult,
  PhotoNewLeader,
  PhotoPreview,
  PhotoPreviewRow,
  PhotoReadResult,
  PhotoTour,
} from "../../services/tourPhoto.types";
import { errText, isEdited, typeKey } from "./helpers";
import type { Item, Step } from "./types";

// Estado y acciones del modal de foto: leer la imagen, pedir la vista previa,
// editar filas, añadir guías nuevos y confirmar.
export function usePhotoImport() {
  const reqRef = useRef(0); // descarta respuestas de vistas previas antiguas

  const [step, setStep] = useState<Step>("pick");
  const [image, setImage] = useState<string | null>(null);
  const [read, setRead] = useState<PhotoReadResult | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [preview, setPreview] = useState<PhotoPreview | null>(null);
  const [confirmResult, setConfirmResult] = useState<PhotoConfirmResult | null>(
    null,
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [acceptedTypes, setAcceptedTypes] = useState<string[]>([]);

  const busy = step === "reading" || step === "checking" || step === "saving";

  function handleImage(file: File | null) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setImage(reader.result as string);
      setRead(null);
      setItems([]);
      setPreview(null);
      setErrorMsg(null);
      setAcceptedTypes([]);
      setStep("ready");
    };
    reader.readAsDataURL(file);
  }

  function reset() {
    reqRef.current++;
    setImage(null);
    setRead(null);
    setItems([]);
    setPreview(null);
    setErrorMsg(null);
    setAcceptedTypes([]);
    setEditingIndex(null);
    setRefreshing(false);
    setStep("pick");
  }

  // Vuelve a pedir la vista previa con los tours ya editados: la edge
  // recalcula IDs, estados y avisos, así que no hay que duplicar su lógica.
  async function refresh(next: Item[]) {
    const id = ++reqRef.current;
    setRefreshing(true);
    setErrorMsg(null);
    try {
      const p = await previewPhotoTours(next.map((i) => i.cur));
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
    if (!image) return;
    setErrorMsg(null);
    try {
      setStep("reading");
      const r = await readToursFromImage(image);
      setRead(r);
      const list = r.tours.map((t) => ({ cur: t, orig: t }));
      setItems(list);

      setStep("checking");
      setPreview(await previewPhotoTours(r.tours));
      setStep("preview");
    } catch (err) {
      setErrorMsg(errText(err, "Error leyendo la imagen."));
      setStep("error");
    }
  }

  async function handleConfirm() {
    if (!read) return;
    setStep("saving");
    setErrorMsg(null);
    try {
      setConfirmResult(await confirmPhotoTours(items.map((i) => i.cur)));
      setStep("done");
      // No hace falta refrescar el calendario a mano: la suscripción Realtime
      // de useSupabaseEvents recoge los tours nuevos sola.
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
  const saveEdit = (i: number, cur: PhotoTour) =>
    updateItems(items.map((it, k) => (k === i ? { ...it, cur } : it)));
  const restoreEdit = (i: number) =>
    updateItems(items.map((it, k) => (k === i ? { ...it, cur: it.orig } : it)));
  const removeRow = (i: number) => updateItems(items.filter((_, k) => k !== i));

  // "Usar «Kali»": cambia el guía de todas las filas afectadas.
  function applySimilar(leader: PhotoNewLeader, name: string) {
    const rows = new Set(leader.rows);
    updateItems(
      items.map((it, k) =>
        rows.has(k) ? { ...it, cur: { ...it.cur, guide: name } } : it,
      ),
    );
  }

  async function addLeaders(list: PhotoNewLeader[]) {
    setAdding(true);
    setErrorMsg(null);
    try {
      await addPhotoLeaders(
        list.map((l) => ({ name: l.name, phone: l.phone })),
      );
      await refresh(items);
    } catch (err) {
      setErrorMsg(errText(err, "No pude añadir el tour leader."));
    } finally {
      setAdding(false);
    }
  }

  const acceptType = (name: string) =>
    setAcceptedTypes((p) => [...p, typeKey(name)]);

  // ── Derivados ──
  const pendingLeaders = preview?.newLeaders ?? [];
  const pendingTypes = (preview?.newTourTypes ?? []).filter(
    (t) => !acceptedTypes.includes(typeKey(t.name)),
  );
  const newLeaderRows = useMemo(
    () => new Set(pendingLeaders.flatMap((l) => l.rows)),
    [pendingLeaders],
  );
  const newTypeRows = useMemo(
    () => new Set(pendingTypes.flatMap((t) => t.rows)),
    [pendingTypes],
  );

  const groups = useMemo(() => {
    const map = new Map<string, PhotoPreviewRow[]>();
    for (const r of preview?.rows ?? []) {
      map.set(r.date, [...(map.get(r.date) ?? []), r]);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [preview]);

  const count = preview?.rows.length ?? 0;
  const editedCount = items.filter(isEdited).length;
  const inPreview = step === "preview" || step === "saving";
  const canConfirm =
    inPreview &&
    count > 0 &&
    !refreshing &&
    !adding &&
    pendingLeaders.length === 0;

  const title =
    step === "done"
      ? "Tours guardados"
      : inPreview && preview
        ? `Se han leído ${count} tour${count !== 1 ? "s" : ""}`
        : "Añadir tour desde foto";

  const showImage =
    image &&
    (step === "ready" ||
      step === "reading" ||
      step === "checking" ||
      step === "error");

  const editingItem = editingIndex !== null ? items[editingIndex] : undefined;

  return {
    step,
    image,
    read,
    items,
    preview,
    confirmResult,
    errorMsg,
    refreshing,
    adding,
    editingIndex,
    setEditingIndex,
    busy,
    handleImage,
    reset,
    handleContinue,
    handleConfirm,
    saveEdit,
    restoreEdit,
    removeRow,
    applySimilar,
    addLeaders,
    acceptType,
    pendingLeaders,
    pendingTypes,
    newLeaderRows,
    newTypeRows,
    groups,
    editedCount,
    inPreview,
    canConfirm,
    title,
    showImage,
    editingItem,
  };
}
