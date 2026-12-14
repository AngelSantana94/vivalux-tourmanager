import type { PdfSettings } from "../../services/pdfTours.types";
import { LANGUAGES, SHEET_OPTIONS } from "./constants";

// ─── AJUSTES (operador / agenda / idioma) ───────────────────────────────────
export default function SettingsCard({
  settings,
  disabled,
  onChange,
  onCommit,
}: {
  settings: PdfSettings;
  disabled: boolean;
  onChange: (next: PdfSettings) => void;
  /** Se llama cuando un cambio debe recalcular la vista previa. */
  onCommit: (next: PdfSettings) => void;
}) {
  const label =
    "text-[11px] font-bold text-neutral-500 uppercase tracking-[0.08em] mb-1 block";
  return (
    <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-2.5 flex flex-col gap-2.5">
      <div>
        <span className={label}>Agenda donde se anotan los tours</span>
        <div className="grid grid-cols-2 gap-2">
          {SHEET_OPTIONS.map((o) => (
            <label
              key={o.value}
              className={`flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 transition ${
                settings.sheet === o.value
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-neutral-200 bg-white hover:bg-neutral-100"
              } ${disabled ? "opacity-50 pointer-events-none" : ""}`}
            >
              <input
                type="radio"
                name="pdf-sheet"
                className="radio radio-primary radio-xs"
                checked={settings.sheet === o.value}
                disabled={disabled}
                onChange={() => {
                  const next = { ...settings, sheet: o.value };
                  onChange(next);
                  onCommit(next);
                }}
              />
              <span className="text-sm font-bold">{o.label}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor="pdf-operator" className={label}>
            Operador
          </label>
          <input
            id="pdf-operator"
            value={settings.operator}
            disabled={disabled}
            onChange={(e) =>
              onChange({ ...settings, operator: e.target.value })
            }
            onBlur={() => onCommit(settings)}
            className="input input-bordered input-sm w-full rounded-xl bg-white border-neutral-300"
          />
        </div>
        <div>
          <label htmlFor="pdf-language" className={label}>
            Idioma
          </label>
          <select
            id="pdf-language"
            value={settings.language}
            disabled={disabled}
            onChange={(e) =>
              onChange({ ...settings, language: e.target.value })
            }
            className="select select-bordered select-sm w-full rounded-xl bg-white border-neutral-300"
          >
            {LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
