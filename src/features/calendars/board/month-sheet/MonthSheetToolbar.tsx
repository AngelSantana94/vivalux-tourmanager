import { Copy, Pencil, Search, Trash2, X } from "lucide-react";
import { ACT_BTN, STATUSES, STATUS_DOT } from "./constants";
import Chip from "./Chip";
import ColumnsMenu from "./ColumnsMenu";
import type { SheetStats } from "./types";

// ─── BARRAS DE LA HOJA ──────────────────────────────────────────────────────
// Arriba: búsqueda, filtros rápidos (Todos / un estado / Sin guía) y pax del mes.
// Debajo: acciones sobre las filas marcadas (solo admin) y menú de columnas.
export default function MonthSheetToolbar({
  isAdmin,
  monthCount,
  stats,
  search,
  onSearch,
  statusFilter,
  onStatusFilter,
  onlyNoGuide,
  onOnlyNoGuide,
  selectedCount,
  onDuplicate,
  onEdit,
  onDelete,
  onClearSelection,
  hidden,
  onToggleColumn,
  onShowAllColumns,
}: {
  isAdmin: boolean;
  monthCount: number; // tours del mes (antes de filtrar)
  stats: SheetStats;
  search: string;
  onSearch: (v: string) => void;
  statusFilter: string;
  onStatusFilter: (v: string) => void;
  onlyNoGuide: boolean;
  onOnlyNoGuide: (v: boolean) => void;
  selectedCount: number;
  onDuplicate: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onClearSelection: () => void;
  hidden: Set<string>;
  onToggleColumn: (key: string) => void;
  onShowAllColumns: () => void;
}) {
  const nSel = selectedCount;

  return (
    <>
      {/* BARRA SUPERIOR: búsqueda + resumen + filtros rápidos */}
      <div className="flex-none flex flex-wrap items-center gap-2 px-3 py-2 border-b border-base-content/10 bg-base-100">
        <div className="relative">
          <Search
            size={14}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 opacity-40"
          />
          <input
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Buscar tour, ID, guía, operador…"
            className="h-8 w-64 pl-8 pr-7 text-xs rounded-lg border border-base-content/15 bg-base-100 outline-none focus:border-primary"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearch("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 opacity-40 hover:opacity-80"
            >
              <X size={13} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <Chip
            active={!statusFilter && !onlyNoGuide}
            onClick={() => {
              onStatusFilter("");
              onOnlyNoGuide(false);
            }}
          >
            Todos <b>{monthCount}</b>
          </Chip>
          {STATUSES.map((s) => (
            <Chip
              key={s}
              active={statusFilter === s}
              onClick={() => onStatusFilter(statusFilter === s ? "" : s)}
              dot={STATUS_DOT[s]}
            >
              {s} <b>{stats.byStatus[s] ?? 0}</b>
            </Chip>
          ))}
          <Chip
            active={onlyNoGuide}
            onClick={() => onOnlyNoGuide(!onlyNoGuide)}
            tone="warn"
          >
            Sin guía <b>{stats.noGuide}</b>
          </Chip>
        </div>

        <div className="ml-auto flex items-center gap-3 text-xs text-base-content/55">
          <span>
            <b className="text-base-content/80 tabular-nums">{stats.pax}</b> pax
          </span>
          {!isAdmin && <span className="hidden xl:inline">Solo lectura</span>}
        </div>
      </div>

      {/* BARRA DE ACCIONES: selección + columnas */}
      <div className="flex-none flex flex-wrap items-center gap-2 px-3 py-2 border-b border-base-content/10 bg-base-200/40">
        {isAdmin && (
          <>
            <button
              type="button"
              onClick={onDuplicate}
              disabled={nSel === 0}
              className={`${ACT_BTN} border-base-content/20 hover:bg-base-200`}
            >
              <Copy size={14} /> Duplicar
            </button>
            <button
              type="button"
              onClick={onEdit}
              disabled={nSel !== 1}
              title={
                nSel > 1 ? "Selecciona una sola fila para editarla" : undefined
              }
              className={`${ACT_BTN} border-base-content/20 hover:bg-base-200`}
            >
              <Pencil size={14} /> Editar
            </button>
            <button
              type="button"
              onClick={onDelete}
              disabled={nSel === 0}
              className={`${ACT_BTN} border-rose-300 text-rose-700 hover:bg-rose-50`}
            >
              <Trash2 size={14} /> Borrar
            </button>

            <span className="text-xs text-base-content/55 ml-1">
              {nSel > 0 ? (
                <>
                  <b className="text-base-content/80 tabular-nums">{nSel}</b>{" "}
                  {nSel === 1 ? "seleccionado" : "seleccionados"} ·{" "}
                  <button
                    type="button"
                    onClick={onClearSelection}
                    className="underline hover:text-base-content"
                  >
                    limpiar
                  </button>
                </>
              ) : (
                "Marca filas con la casilla (Mayús para un rango)"
              )}
            </span>
          </>
        )}

        <ColumnsMenu
          hidden={hidden}
          onToggle={onToggleColumn}
          onShowAll={onShowAllColumns}
        />
      </div>
    </>
  );
}
