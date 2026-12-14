import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  Check,
  Euro,
  GitMerge,
  Pencil,
  Phone,
  Trash2,
  X,
} from "lucide-react";
import {
  deleteDirectoryItem,
  getItemUsage,
  markNotDuplicate,
  renameDirectoryItem,
  setLeaderPhone,
} from "./services/directory.adapter";
import type { DirectoryItem } from "./services/directory.types";
import DirectoryMergeModal from "./DirectoryMergeModal";
import DirectoryAddForm from "./DirectoryAddForm";
import DirectoryAttachmentRules from "./DirectoryAttachmentRules";
import DirectoryRates from "./rates";
import {
  errorMessage,
  findSimilarIds,
  KIND_LABEL,
  type ListKind,
} from "./directoryUtils";

export interface DirectoryListProps {
  kind: ListKind;
  items: DirectoryItem[];
  /** Proveedor en el que estamos (null = "Sin proveedor"). */
  providerId: string | null;
  /** Operadores de este proveedor (para colgar de ellos un guía correo nuevo). */
  providerOperators: DirectoryItem[];
  /** Pares marcados como "no son el mismo" (ver pairKey). */
  dismissed: Set<string>;
  /** Se llama tras añadir, renombrar, fusionar, eliminar o descartar. */
  onChanged: () => Promise<void>;
}

const showPhone = (p: string) => (p.startsWith("+") ? p : `+${p}`);

const SINGULAR: Record<ListKind, string> = {
  operator: "operador",
  leader: "guía correo",
};

type OperatorTab = "list" | "photos" | "rates";

const TAB_BASE =
  "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-all active:scale-95";
const TAB_ACTIVE = "bg-primary text-primary-content shadow-sm";
const TAB_IDLE = "text-base-content/50 hover:text-base-content";

export default function DirectoryList({
  kind,
  items,
  providerId,
  providerOperators,
  dismissed,
  onChanged,
}: DirectoryListProps) {
  // Array (no Set) para saber cuál fue el último elegido.
  const [selected, setSelected] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [draftPhone, setDraftPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [merging, setMerging] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  // Pestañas (solo en la lista de operadores): lista normal / fotos que exige
  // cada operador / tarifas y precio de radio. Las tablas de fotos y tarifas se
  // montan la primera vez que se abren y después solo se ocultan, para no
  // perder los cambios sin confirmar.
  const isOperator = kind === "operator";
  const [tab, setTab] = useState<OperatorTab>("list");
  const [photosOpened, setPhotosOpened] = useState(false);
  const [photosDirty, setPhotosDirty] = useState(false);
  const [ratesOpened, setRatesOpened] = useState(false);
  const [ratesDirty, setRatesDirty] = useState(false);
  const showList = !isOperator || tab === "list";

  // Más tours primero; a igualdad de tours, orden alfabético.
  const sortedItems = useMemo(
    () =>
      [...items].sort(
        (a, b) => b.tours - a.tours || a.name.localeCompare(b.name, "es"),
      ),
    [items],
  );

  const similarIds = useMemo(
    () => findSimilarIds(items, dismissed),
    [items, dismissed],
  );
  const chosen = selected
    .map((id) => items.find((i) => i.id === id))
    .filter((i): i is DirectoryItem => !!i);
  const lastId = selected[selected.length - 1];
  const panelOpen = chosen.length >= 2;

  // Al aparecer el panel, lo traemos a la vista sin que haya que buscarlo.
  useEffect(() => {
    if (panelOpen) {
      panelRef.current?.scrollIntoView({
        block: "nearest",
        behavior: "smooth",
      });
    }
  }, [panelOpen, selected.length]);

  function openTab(next: OperatorTab) {
    setTab(next);
    if (next === "photos") setPhotosOpened(true);
    if (next === "rates") setRatesOpened(true);
  }

  function toggle(id: string) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  function startEdit(item: DirectoryItem) {
    setEditingId(item.id);
    setDraft(item.name);
    setDraftPhone(item.phone ?? "");
  }

  async function saveEdit(item: DirectoryItem) {
    const name = draft.trim();
    const phone = draftPhone.trim();
    const nameChanged = !!name && name !== item.name;
    const phoneChanged = kind === "leader" && phone !== (item.phone ?? "");

    if (!nameChanged && !phoneChanged) {
      setEditingId(null);
      return;
    }
    setBusy(true);
    try {
      if (nameChanged) await renameDirectoryItem(kind, item.id, name);
      if (phoneChanged) await setLeaderPhone(item.id, phone);
      setEditingId(null);
      await onChanged();
    } catch (err) {
      alert(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function notSame() {
    setBusy(true);
    try {
      await markNotDuplicate(kind, selected);
      setSelected([]);
      await onChanged();
    } catch (err) {
      alert(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(item: DirectoryItem) {
    setBusy(true);
    try {
      // El contador de la fila es solo de este proveedor; el borrado es global.
      const usage = await getItemUsage(kind, item.id);

      const lines = [`¿Eliminar ${SINGULAR[kind]} «${item.name}»?`, ""];
      if (usage.tours > 0) {
        lines.push(
          `Se quitará de ${usage.tours} tours (en todos los proveedores): quedarán sin ${SINGULAR[kind]}.`,
        );
      } else {
        lines.push("No tiene tours asociados.");
      }
      if (kind === "operator" && usage.leaders > 0) {
        lines.push(
          `Se desvinculará de ${usage.leaders} guías correo (no se borran).`,
        );
      }
      lines.push(
        "",
        "Si este nombre sigue apareciendo en el Sheet, se volverá a crear en la próxima importación. Para evitarlo, mejor fusiónalo con el correcto.",
      );

      if (!window.confirm(lines.join("\n"))) return;

      await deleteDirectoryItem(kind, item.id);
      setSelected((prev) => prev.filter((id) => id !== item.id));
      if (editingId === item.id) setEditingId(null);
      await onChanged();
    } catch (err) {
      alert(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const addForm = (
    <DirectoryAddForm
      kind={kind}
      providerId={providerId}
      providerOperators={providerOperators}
      onAdded={onChanged}
    />
  );

  return (
    <div className="flex flex-col gap-2">
      {isOperator ? (
        // Pestañas junto al botón de añadir operador
        <div className="flex flex-wrap items-start gap-2">
          <div className="inline-flex shrink-0 rounded-full bg-base-200 p-1">
            <button
              type="button"
              onClick={() => openTab("list")}
              aria-pressed={tab === "list"}
              className={`${TAB_BASE} ${tab === "list" ? TAB_ACTIVE : TAB_IDLE}`}
            >
              Operadores
            </button>

            <button
              type="button"
              onClick={() => openTab("photos")}
              aria-pressed={tab === "photos"}
              className={`${TAB_BASE} ${tab === "photos" ? TAB_ACTIVE : TAB_IDLE}`}
            >
              <Camera size={13} />
              Fotos operador
              {photosDirty && (
                <span
                  className="h-1.5 w-1.5 rounded-full bg-amber-500"
                  title="Cambios sin confirmar"
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => openTab("rates")}
              aria-pressed={tab === "rates"}
              className={`${TAB_BASE} ${tab === "rates" ? TAB_ACTIVE : TAB_IDLE}`}
            >
              <Euro size={13} />
              Tarifas
              {ratesDirty && (
                <span
                  className="h-1.5 w-1.5 rounded-full bg-amber-500"
                  title="Cambios sin confirmar"
                />
              )}
            </button>
          </div>

          {tab === "list" && <div className="min-w-0 flex-1">{addForm}</div>}
        </div>
      ) : (
        addForm
      )}

      {isOperator && photosOpened && (
        <div className={tab === "photos" ? "" : "hidden"}>
          <DirectoryAttachmentRules
            providerId={providerId}
            operators={items}
            onDirtyChange={setPhotosDirty}
          />
        </div>
      )}

      {isOperator && ratesOpened && (
        <div className={tab === "rates" ? "" : "hidden"}>
          <DirectoryRates
            providerId={providerId}
            operators={items}
            onDirtyChange={setRatesDirty}
          />
        </div>
      )}

      {showList && (
        <>
          {items.length === 0 && (
            <p className="text-sm opacity-50 px-1 py-6">
              No hay {KIND_LABEL[kind]}.
            </p>
          )}

          {similarIds.size > 0 && (
            <p className="text-xs text-amber-700 flex items-center gap-1.5 px-1">
              <AlertTriangle size={13} />
              Hay nombres parecidos. Márcalos y elige «Fusionar» si son el mismo
              o «No son el mismo» si no lo son.
            </p>
          )}

          {sortedItems.map((item) => {
            const editing = editingId === item.id;
            return (
              <div key={item.id} className="flex flex-col gap-2">
                <div className="flex items-center gap-3 rounded-2xl border border-base-content/10 bg-base-100 [html[data-theme='light']_&]:bg-white shadow-sm px-4 py-3">
                  <input
                    type="checkbox"
                    className="checkbox checkbox-sm"
                    checked={selected.includes(item.id)}
                    onChange={() => toggle(item.id)}
                    aria-label={`Seleccionar ${item.name}`}
                  />

                  {editing ? (
                    <div className="flex-1 min-w-0 flex flex-col sm:flex-row gap-2">
                      <input
                        autoFocus
                        type="text"
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") saveEdit(item);
                          if (e.key === "Escape") setEditingId(null);
                        }}
                        placeholder="Nombre"
                        className="input input-bordered input-sm flex-1 min-w-0"
                      />
                      {kind === "leader" && (
                        <input
                          type="tel"
                          value={draftPhone}
                          onChange={(e) => setDraftPhone(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") saveEdit(item);
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          placeholder="Teléfono (34 600...)"
                          className="input input-bordered input-sm sm:w-44"
                        />
                      )}
                    </div>
                  ) : (
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold truncate">
                          {item.name}
                        </span>
                        {similarIds.has(item.id) && (
                          <span className="badge badge-warning badge-sm shrink-0">
                            Posible duplicado
                          </span>
                        )}
                      </div>
                      {kind === "leader" && (
                        <span className="text-xs opacity-60 flex items-center gap-1 mt-0.5">
                          <Phone size={11} />
                          {item.phone ? showPhone(item.phone) : "Sin teléfono"}
                        </span>
                      )}
                    </div>
                  )}

                  <span className="text-xs opacity-50 shrink-0">
                    {item.tours} tours
                  </span>

                  {editing ? (
                    <div className="flex gap-1 shrink-0">
                      <button
                        className="btn btn-success btn-xs btn-square"
                        onClick={() => saveEdit(item)}
                        disabled={busy}
                        aria-label="Guardar"
                      >
                        <Check size={14} />
                      </button>
                      <button
                        className="btn btn-ghost btn-xs btn-square"
                        onClick={() => setEditingId(null)}
                        disabled={busy}
                        aria-label="Cancelar"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ) : (
                    <div className="flex gap-0.5 shrink-0">
                      <button
                        className="btn btn-ghost btn-xs btn-square"
                        onClick={() => startEdit(item)}
                        disabled={busy}
                        aria-label={`Editar ${item.name}`}
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        className="btn btn-ghost btn-xs btn-square text-error"
                        onClick={() => handleDelete(item)}
                        disabled={busy}
                        aria-label={`Eliminar ${item.name}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  )}
                </div>

                {/* Panel de acciones: justo debajo del último elegido */}
                {panelOpen && item.id === lastId && (
                  <div
                    ref={panelRef}
                    className="ml-8 flex flex-wrap items-center gap-2 rounded-2xl bg-base-100 [html[data-theme='light']_&]:bg-white border border-primary/30 shadow-lg px-4 py-2"
                  >
                    <span className="text-sm font-semibold mr-auto">
                      {chosen.length} seleccionados
                    </span>
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => setSelected([])}
                      disabled={busy}
                    >
                      Cancelar
                    </button>
                    <button
                      className="btn btn-outline btn-sm"
                      onClick={notSame}
                      disabled={busy}
                    >
                      No son el mismo
                    </button>
                    <button
                      className="btn btn-primary btn-sm gap-1.5"
                      onClick={() => setMerging(true)}
                      disabled={busy}
                    >
                      <GitMerge size={15} />
                      Fusionar
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </>
      )}

      {merging && panelOpen && (
        <DirectoryMergeModal
          kind={kind}
          items={chosen}
          onClose={() => setMerging(false)}
          onDone={async () => {
            setSelected([]);
            setMerging(false);
            await onChanged();
          }}
        />
      )}
    </div>
  );
}
