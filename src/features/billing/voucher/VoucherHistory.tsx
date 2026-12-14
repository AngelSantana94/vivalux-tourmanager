import { useEffect, useState } from "react";
import { FileText, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  createVoucherSignedUrl,
  deleteVoucher,
  fetchVoucherHistory,
  type VoucherRow,
} from "../services/voucher.adapter";
import VoucherModal from "./VoucherModal";
import type { VoucherView } from "./types";

function currentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export default function VoucherHistory({
  refreshKey,
}: {
  refreshKey?: string;
}) {
  const { t } = useTranslation("billing");
  const [rows, setRows] = useState<VoucherRow[] | null>(null);
  const [open, setOpen] = useState<VoucherView | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [month, setMonth] = useState<string>(currentMonth()); // "" = todos

  useEffect(() => {
    let cancelled = false;
    setRows(null);

    fetchVoucherHistory(month)
      .then((data) => {
        if (!cancelled) setRows(data);
      })
      .catch(() => {
        if (cancelled) return;
        setError("No se pudo cargar el historial.");
        setRows([]);
      });

    return () => {
      cancelled = true;
    };
  }, [refreshKey, month]);

  async function openRow(r: VoucherRow) {
    setOpening(r.id);
    setError(null);
    try {
      const pdfUrl = await createVoucherSignedUrl(r.pdf_path);
      setOpen({ id: r.id, pdfUrl, numero: r.numero, empresa: r.empresa });
    } catch {
      setError("No se pudo abrir el voucher.");
    } finally {
      setOpening(null);
    }
  }

  async function deleteRow(r: VoucherRow) {
    if (!window.confirm(t("vouchers.messages.deleteConfirmation"))) return;
    setDeleting(r.id);
    setError(null);
    try {
      await deleteVoucher(r.id);
      setRows((prev) => prev?.filter((x) => x.id !== r.id) ?? prev);
    } catch {
      setError(t("vouchers.messages.deleteError"));
    } finally {
      setDeleting(null);
    }
  }

  return (
    <div className="bg-base-100 [html[data-theme='light']_&]:bg-white border border-base-content/10 rounded-2xl p-5 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="text-xs font-bold opacity-40 uppercase tracking-widest">
          Historial
        </h2>
        <div className="ml-auto flex items-center gap-2">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="input input-bordered input-sm"
            aria-label="Mes del historial"
          />
          {month && (
            <button
              type="button"
              onClick={() => setMonth("")}
              className="btn btn-ghost btn-xs"
            >
              Ver todos
            </button>
          )}
        </div>
      </div>

      {error && <p className="mb-2 text-sm text-red-500">{error}</p>}

      {!rows ? (
        <span className="loading loading-spinner loading-sm" />
      ) : rows.length === 0 ? (
        <p className="text-sm opacity-50">
          {month
            ? "No hay vouchers en este mes."
            : "Aún no has generado vouchers."}
        </p>
      ) : (
        <ul className="flex flex-col">
          {rows.map((r) => (
            <li
              key={r.id}
              className="flex items-center gap-1 border-b border-base-content/5 last:border-none"
            >
              <button
                onClick={() => openRow(r)}
                disabled={opening === r.id || deleting === r.id}
                className="flex-1 min-w-0 flex items-center gap-3 py-2.5 text-left hover:bg-base-content/[0.03] disabled:opacity-50"
              >
                <FileText size={16} className="opacity-40 shrink-0" />
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-semibold truncate">
                    {r.empresa}
                  </span>
                  <span className="block text-xs opacity-50">
                    {r.numero} ·{" "}
                    {new Date(r.created_at).toLocaleDateString("es-ES")}
                  </span>
                </span>
                <span className="text-sm font-semibold">{r.importe} €</span>
              </button>
              <button
                type="button"
                onClick={() => deleteRow(r)}
                disabled={deleting === r.id}
                className="btn btn-ghost btn-xs btn-square text-red-500 disabled:opacity-40"
                aria-label="Eliminar voucher"
                title="Eliminar"
              >
                {deleting === r.id ? (
                  <span className="loading loading-spinner loading-xs" />
                ) : (
                  <Trash2 size={14} />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}

      {open && (
        <VoucherModal
          voucher={open}
          mode="history"
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
