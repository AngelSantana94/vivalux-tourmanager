import { FileText, Loader2, Sparkles } from "lucide-react";
import type { PdfSettings } from "../../services/pdfTours.types";
import { PX } from "./constants";
import SettingsCard from "./SettingsCard";
import type { PickedFile, Step } from "./types";

// Archivo elegido (o leyéndose): su vista previa, los ajustes y el estado de
// la lectura con IA. Los ajustes aquí no recalculan nada: aún no hay vista previa.
export default function FileStep({
  file,
  step,
  busy,
  settings,
  onSettings,
}: {
  file: PickedFile;
  step: Step;
  busy: boolean;
  settings: PdfSettings;
  onSettings: (s: PdfSettings) => void;
}) {
  return (
    <div className={`${PX} py-3 sm:py-5 flex flex-col gap-3`}>
      {file.imageUrl ? (
        <div className="rounded-2xl overflow-hidden border border-neutral-200 bg-neutral-50">
          <img
            src={file.imageUrl}
            alt="Documento seleccionado"
            className="w-full max-h-[40vh] object-contain"
          />
        </div>
      ) : (
        <div className="flex items-center gap-3 rounded-2xl border border-neutral-200 bg-neutral-50 px-3 py-3">
          <FileText size={22} className="text-neutral-500 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-semibold truncate">{file.name}</p>
            <p className="text-xs text-neutral-500">
              {(file.size / 1024).toFixed(0)} KB
            </p>
          </div>
        </div>
      )}

      <SettingsCard
        settings={settings}
        disabled={busy}
        onChange={onSettings}
        onCommit={() => {}}
      />

      <div className="flex items-center gap-2 rounded-2xl bg-primary/10 text-primary px-3 py-3 text-xs">
        {busy ? (
          <Loader2 size={16} className="shrink-0 animate-spin" />
        ) : (
          <Sparkles size={16} className="shrink-0" />
        )}
        <span>
          {step === "reading"
            ? "Leyendo el documento con IA..."
            : step === "checking"
              ? "Comprobando los tours..."
              : "La IA lee un tour por día. Después podrás editar cualquier campo."}
        </span>
      </div>
    </div>
  );
}
