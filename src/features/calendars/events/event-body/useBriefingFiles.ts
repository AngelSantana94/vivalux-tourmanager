import { useCallback, useEffect, useState } from "react";
import {
  fetchBriefingFiles,
  removeBriefingFile,
  uploadBriefingFile,
  type BriefingFile,
} from "../../services/tourBriefings.adapter";
import { errText } from "./helpers";

// Estado y acciones del briefing de un tour.
export function useBriefingFiles(tourId: string) {
  const [files, setFiles] = useState<BriefingFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  const load = useCallback(async () => {
    try {
      setFiles(await fetchBriefingFiles(tourId));
    } catch (err) {
      console.error("Error cargando los archivos del briefing:", err);
      setFiles([]);
      setErrors(["No se pudieron cargar los archivos."]);
    } finally {
      setLoading(false);
    }
  }, [tourId]);

  // Al abrir otro tour se vacía lo anterior y se vuelve a cargar.
  useEffect(() => {
    setErrors([]);
    setFiles([]);
    setLoading(true);
    void load();
  }, [load]);

  async function addFiles(picked: File[]) {
    if (picked.length === 0) return;

    setBusy(true);
    setErrors([]);

    const failed: string[] = [];

    // Uno a uno: si un archivo falla, los demás se suben igualmente.
    for (let i = 0; i < picked.length; i++) {
      const file = picked[i];
      try {
        await uploadBriefingFile(tourId, file, i);
      } catch (err) {
        failed.push(`${file.name}: ${errText(err, "no se pudo subir.")}`);
      }
    }

    setErrors(failed);
    await load();
    setBusy(false);
  }

  async function removeFile(file: BriefingFile) {
    if (!window.confirm(`¿Quitar "${file.name}" de este tour?`)) return;

    setBusy(true);
    setErrors([]);
    try {
      await removeBriefingFile(file);
      setFiles((prev) => prev.filter((f) => f.id !== file.id));
    } catch (err) {
      setErrors([errText(err, "No se pudo quitar el archivo.")]);
    } finally {
      setBusy(false);
    }
  }

  return { files, loading, busy, errors, addFiles, removeFile };
}
