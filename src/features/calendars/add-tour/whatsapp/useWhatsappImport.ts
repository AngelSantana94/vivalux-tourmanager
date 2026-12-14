import { useEffect, useMemo, useState } from "react";
import {
  confirmWhatsappTours,
  fetchVisolumeLeaders,
  previewWhatsappTours,
} from "../../services/whatsappTours.adapter";
import type {
  WhatsappConfirmResult,
  WhatsappPreview,
} from "../../services/whatsappTours.types";
import { isClub60Type, matchLeader } from "./helpers";
import type {
  LeaderRow,
  OverrideMap,
  Step,
  ViewRow,
  WhatsappRowOverride,
} from "./types";

// Estado y acciones del modal de WhatsApp: pegar el mensaje, pedir la vista
// previa, emparejar guías con la BD, editar filas y confirmar la importación.
export function useWhatsappImport({
  isOpen,
  onClose,
  onImported,
}: {
  isOpen: boolean;
  onClose: () => void;
  // Se llama tras una importación correcta, para que la pantalla recargue tours.
  onImported?: () => void | Promise<void>;
}) {
  const currentYear = new Date().getFullYear();

  const [step, setStep] = useState<Step>("paste");
  const [text, setText] = useState("");
  const [year, setYear] = useState<number>(currentYear);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<WhatsappPreview | null>(null);
  const [result, setResult] = useState<WhatsappConfirmResult | null>(null);

  // Ediciones de la admin, por row.index. Valen solo para el texto con el que
  // se generó la vista previa (editsFor): si el texto cambia, se descartan.
  const [edits, setEdits] = useState<OverrideMap>({});
  const [editsFor, setEditsFor] = useState("");
  const [editingIndex, setEditingIndex] = useState<number | null>(null);

  const [leaders, setLeaders] = useState<LeaderRow[]>([]);

  useEffect(() => {
    if (step !== "preview" || leaders.length) return;
    void fetchVisolumeLeaders().then(setLeaders);
  }, [step, leaders.length]);

  // Al cerrar se limpia todo, para que la próxima vez empiece en blanco.
  useEffect(() => {
    if (isOpen) return;
    setStep("paste");
    setText("");
    setYear(currentYear);
    setLoading(false);
    setError(null);
    setPreview(null);
    setResult(null);
    setEdits({});
    setEditsFor("");
    setEditingIndex(null);
    setLeaders([]);
  }, [isOpen, currentYear]);

  function handleClose() {
    if (loading) return; // no se cierra a mitad de una petición
    onClose();
  }

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      // Con el modal de edición abierto, Escape cierra solo ese.
      if (e.key === "Escape" && !loading && editingIndex === null) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, loading, onClose, editingIndex]);

  // Guías del mensaje que coinciden con uno de la BD.
  const autoMatches = useMemo(() => {
    const map: Record<
      number,
      { leader: string; leader_phone: string | null; leader_matched: true }
    > = {};
    if (!leaders.length) return map;
    for (const r of preview?.rows ?? []) {
      if (!r.leader || isClub60Type(r.tour_type)) continue;
      const hit = matchLeader(r.leader, leaders);
      if (hit)
        map[r.index] = {
          leader: hit.name,
          leader_phone: hit.phone,
          leader_matched: true,
        };
    }
    return map;
  }, [preview, leaders]);

  // Lo detectado + emparejado con la BD (base sobre la que edita la admin)
  const baseRows = useMemo(
    () =>
      (preview?.rows ?? []).map((r) => ({
        ...r,
        ...(autoMatches[r.index] ?? {}),
      })) as ViewRow[],
    [preview, autoMatches],
  );

  // Lo que ve la admin: base + sus ediciones
  const viewRows = useMemo(
    () =>
      baseRows.map((r) => {
        const e = edits[r.index];
        if (!e) return r;
        return {
          ...r,
          ...e,
          ...("leader" in e
            ? { leader_phone: null, leader_matched: false }
            : {}),
        };
      }) as ViewRow[],
    [baseRows, edits],
  );

  // Lo que se manda a la edge
  const overrides = useMemo(() => {
    const out: Record<number, WhatsappRowOverride> = {};
    for (const [i, m] of Object.entries(autoMatches)) {
      out[+i] = { leader: m.leader, leader_phone: m.leader_phone };
    }
    for (const [i, e] of Object.entries(edits)) {
      out[+i] = {
        ...(out[+i] ?? {}),
        ...e,
        ...("leader" in e ? { leader_phone: null } : {}),
      };
    }
    return out;
  }, [autoMatches, edits]);

  const rowsByDay = useMemo(() => {
    const map = new Map<string, ViewRow[]>();
    for (const r of viewRows) {
      map.set(r.date, [...(map.get(r.date) ?? []), r]);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [viewRows]);

  const actionable =
    (preview?.summary.toInsert ?? 0) + (preview?.summary.toFill ?? 0);
  const editedCount = Object.keys(edits).length;

  const editingOriginal =
    editingIndex !== null
      ? baseRows.find((r) => r.index === editingIndex)
      : undefined;
  const editingCurrent =
    editingIndex !== null
      ? viewRows.find((r) => r.index === editingIndex)
      : undefined;

  async function handlePaste() {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) setText(clip);
      else setError("El portapapeles está vacío.");
    } catch {
      setError("No pude leer el portapapeles. Pega el texto con Ctrl+V.");
    }
  }

  async function handlePreview() {
    if (!text.trim()) return;
    setLoading(true);
    setError(null);
    try {
      setPreview(await previewWhatsappTours(text, year));
      // Si el texto es el mismo, se conservan las ediciones; si no, se limpian.
      if (text !== editsFor) {
        setEdits({});
        setEditsFor(text);
      }
      setStep("preview");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error inesperado");
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirm() {
    setLoading(true);
    setError(null);
    try {
      const res = await confirmWhatsappTours(text, year, overrides);
      setResult(res);
      setStep("done");
      await onImported?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error inesperado");
    } finally {
      setLoading(false);
    }
  }

  function saveEdit(index: number, ov: WhatsappRowOverride) {
    setEdits((prev) => {
      const next = { ...prev };
      if (Object.keys(ov).length === 0) delete next[index];
      else next[index] = ov;
      return next;
    });
    setEditingIndex(null);
  }

  function restoreEdit(index: number) {
    setEdits((prev) => {
      const next = { ...prev };
      delete next[index];
      return next;
    });
    setEditingIndex(null);
  }

  function backToPaste() {
    setError(null);
    setStep("paste");
  }

  return {
    currentYear,
    step,
    text,
    setText,
    year,
    setYear,
    loading,
    error,
    preview,
    result,
    edits,
    editingIndex,
    setEditingIndex,
    rowsByDay,
    actionable,
    editedCount,
    editingOriginal,
    editingCurrent,
    handleClose,
    handlePaste,
    handlePreview,
    handleConfirm,
    saveEdit,
    restoreEdit,
    backToPaste,
  };
}
