import { useEffect, useMemo, useState } from "react";
import { Check, Info, Loader2 } from "lucide-react";
import {
  fetchOperatorAttachmentRules,
  saveOperatorAttachmentRules,
} from "./services/directory.adapter";
import type {
  DirectoryItem,
  OperatorAttachmentRule,
} from "./services/directory.types";

type RuleField = "requires_voucher" | "requires_pax_photo";
type RuleValues = Pick<OperatorAttachmentRule, RuleField>;

const COLUMNS: { field: RuleField; label: string }[] = [
  { field: "requires_voucher", label: "Foto Voucher" },
  { field: "requires_pax_photo", label: "Foto Grupal" },
];

// Un operador nuevo nace sin exigir nada (así lo crea la base de datos).
const NO_FILES: RuleValues = {
  requires_voucher: false,
  requires_pax_photo: false,
};

const sameRules = (a: RuleValues, b: RuleValues) =>
  a.requires_voucher === b.requires_voucher &&
  a.requires_pax_photo === b.requires_pax_photo;

interface DirectoryAttachmentRulesProps {
  /** null = operadores que están en "Sin proveedor". */
  providerId: string | null;
  /** Operadores de este proveedor (los nombres vienen del Directorio). */
  operators: DirectoryItem[];
  /** Avisa de si hay cambios sin confirmar (para marcarlo en la pestaña). */
  onDirtyChange?: (dirty: boolean) => void;
}

// Tabla de qué archivos tiene que subir el guía para finalizar un tour, según
// el operador. Casilla marcada = obligatorio. Operador con las dos casillas
// vacías = no pide archivos. Los cambios son un borrador hasta pulsar
// "Confirmar cambios", que los envía todos juntos a la base de datos.
export default function DirectoryAttachmentRules({
  providerId,
  operators,
  onDirtyChange,
}: DirectoryAttachmentRulesProps) {
  // Lo que hay guardado en la base de datos / lo que se ha tocado sin guardar.
  const [saved, setSaved] = useState<Record<string, RuleValues>>({});
  const [draft, setDraft] = useState<Record<string, RuleValues>>({});
  const [skipsAttachments, setSkipsAttachments] = useState(false);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  // ── Cargar las reglas guardadas ────────────────────────────────────────

  useEffect(() => {
    let cancelled = false;

    setLoading(true);
    setLoadError(null);

    fetchOperatorAttachmentRules(providerId)
      .then((data) => {
        if (cancelled) return;

        const map: Record<string, RuleValues> = {};
        for (const rule of data.rules) {
          map[rule.id] = {
            requires_voucher: rule.requires_voucher,
            requires_pax_photo: rule.requires_pax_photo,
          };
        }
        setSaved(map);
        setSkipsAttachments(data.skipsAttachments);
      })
      .catch((err) => {
        console.error("Error cargando las reglas de archivos:", err);
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : "No se pudieron cargar las reglas.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [providerId, reloadKey]);

  // El mensaje de "guardado" desaparece solo.
  useEffect(() => {
    if (!justSaved) return;
    const timer = window.setTimeout(() => setJustSaved(false), 2500);
    return () => window.clearTimeout(timer);
  }, [justSaved]);

  // ── Filas y cambios pendientes ─────────────────────────────────────────

  const rows = useMemo(
    () => [...operators].sort((a, b) => a.name.localeCompare(b.name, "es")),
    [operators],
  );

  const valuesOf = (id: string): RuleValues =>
    draft[id] ?? saved[id] ?? NO_FILES;

  // Solo cuenta lo que de verdad es distinto de lo guardado.
  const changes = useMemo(
    () =>
      rows.flatMap<OperatorAttachmentRule>((row) => {
        const edited = draft[row.id];
        if (!edited) return [];
        if (sameRules(edited, saved[row.id] ?? NO_FILES)) return [];
        return [{ id: row.id, ...edited }];
      }),
    [rows, draft, saved],
  );

  const changedIds = useMemo(
    () => new Set(changes.map((c) => c.id)),
    [changes],
  );

  useEffect(() => {
    onDirtyChange?.(changes.length > 0);
  }, [changes.length, onDirtyChange]);

  // ── Acciones ───────────────────────────────────────────────────────────

  function toggle(id: string, field: RuleField) {
    if (skipsAttachments || saving) return;

    const current = valuesOf(id);

    setSaveError(null);
    setJustSaved(false);
    setDraft((prev) => ({
      ...prev,
      [id]: { ...current, [field]: !current[field] },
    }));
  }

  function discard() {
    if (saving) return;
    setDraft({});
    setSaveError(null);
  }

  async function confirm() {
    if (changes.length === 0 || saving || skipsAttachments) return;

    setSaving(true);
    setSaveError(null);

    try {
      await saveOperatorAttachmentRules(changes);

      setSaved((prev) => {
        const next = { ...prev };
        for (const change of changes) {
          next[change.id] = {
            requires_voucher: change.requires_voucher,
            requires_pax_photo: change.requires_pax_photo,
          };
        }
        return next;
      });
      setDraft({});
      setJustSaved(true);
    } catch (err) {
      console.error("Error guardando las reglas de archivos:", err);
      setSaveError(
        err instanceof Error
          ? err.message
          : "No se pudieron guardar los cambios.",
      );
    } finally {
      setSaving(false);
    }
  }

  // ── Render ─────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-10 text-sm text-base-content/50">
        <Loader2 className="h-4 w-4 animate-spin" />
        Cargando reglas...
      </div>
    );
  }

  // Sin lectura no se enseña la tabla: todas las casillas saldrían vacías y
  // confirmar sobrescribiría las reglas reales.
  if (loadError) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-error/20 bg-error/5 px-3 py-3 text-xs text-error">
        <span>{loadError}</span>
        <button
          type="button"
          onClick={() => setReloadKey((k) => k + 1)}
          className="btn btn-xs btn-ghost text-error"
        >
          Reintentar
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="px-1 text-xs text-base-content/60">
        Marca los archivos que el guía debe subir para poder finalizar los tours
        de cada operador. Si dejas las dos casillas vacías, ese operador no pide
        archivos.
      </p>

      {skipsAttachments && (
        <div className="flex items-start gap-2 rounded-2xl border border-sky-200 bg-sky-50 px-3 py-3 text-xs text-sky-800">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            Este proveedor no exige archivos en ninguno de sus tours, así que
            estas casillas no tienen efecto y están bloqueadas.
          </p>
        </div>
      )}

      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-base-content/15 p-4 text-center text-xs text-base-content/40">
          Sin operadores.
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-base-content/10 bg-base-100 [html[data-theme='light']_&]:bg-white">
          <table className="table w-full">
            <thead>
              <tr className="bg-base-200/50 text-[11px] uppercase tracking-wide text-base-content/50">
                <th className="font-semibold">Operador</th>
                {COLUMNS.map(({ field, label }) => (
                  <th
                    key={field}
                    className="w-24 text-center font-semibold sm:w-32"
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {rows.map((row) => {
                const values = valuesOf(row.id);
                const asksNothing =
                  !values.requires_voucher && !values.requires_pax_photo;

                return (
                  <tr
                    key={row.id}
                    className={
                      changedIds.has(row.id)
                        ? "bg-primary/5"
                        : "hover:bg-base-200/30"
                    }
                  >
                    <td className="max-w-0">
                      <div className="truncate text-sm font-semibold">
                        {row.name}
                      </div>
                      {asksNothing && !skipsAttachments && (
                        <div className="text-[11px] text-base-content/40">
                          No pide archivos
                        </div>
                      )}
                    </td>

                    {COLUMNS.map(({ field, label }) => (
                      <td key={field} className="text-center">
                        <input
                          type="checkbox"
                          className="checkbox checkbox-primary"
                          checked={values[field]}
                          disabled={skipsAttachments || saving}
                          onChange={() => toggle(row.id, field)}
                          aria-label={`${row.name}: ${label}`}
                        />
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {saveError && (
        <div className="rounded-2xl border border-error/20 bg-error/5 px-3 py-2 text-xs text-error">
          {saveError}
        </div>
      )}

      {/* Confirmar: al final de la lista */}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <span className="mr-auto px-1 text-xs text-base-content/50">
          {changes.length > 0 ? (
            `${changes.length} ${
              changes.length === 1
                ? "cambio sin guardar"
                : "cambios sin guardar"
            }`
          ) : justSaved ? (
            <span className="inline-flex items-center gap-1 font-semibold text-success">
              <Check className="h-3.5 w-3.5" />
              Cambios guardados
            </span>
          ) : null}
        </span>

        <button
          type="button"
          onClick={discard}
          disabled={changes.length === 0 || saving}
          className="btn btn-sm btn-ghost rounded-xl"
        >
          Descartar
        </button>

        <button
          type="button"
          onClick={() => void confirm()}
          disabled={changes.length === 0 || saving || skipsAttachments}
          className="btn btn-sm btn-primary rounded-xl"
        >
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          Confirmar cambios
        </button>
      </div>
    </div>
  );
}
