import { useEffect, useState } from "react";
import { FileText, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  createAdminVoucherSignedUrl,
  deleteAdminVoucher,
  fetchAdminVoucherHistory,
  type AdminVoucherResult,
  type AdminVoucherRow,
} from "../../services/adminVoucher.adapter";
import { SURFACE } from "../constants";

// ─── Historial de vouchers de admin ─────────────────────────────────────
// Lee la tabla admin_vouchers y genera la URL firmada solo al abrir uno
// (las firmadas caducan, por eso no se guardan).
export default function AdminHistory({
  refreshKey,
  onOpen,
  onDeleted,
}: {
  refreshKey: number;
  onOpen: (r: AdminVoucherResult) => void;
  onDeleted: (id: string) => void;
}) {
  const { t, i18n } = useTranslation("billing");
  const [rows, setRows] = useState<AdminVoucherRow[] | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [month, setMonth] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  }); // "" = todos

  useEffect(() => {
    let cancelled = false;
    setRows(null);

    fetchAdminVoucherHistory(month)
      .then((data) => {
        if (!cancelled) setRows(data);
      })
      .catch(() => {
        if (cancelled) return;
        setError(t("vouchers.history.loadError"));
        setRows([]);
      });

    return () => {
      cancelled = true;
    };
  }, [refreshKey, month, t]);

  async function openRow(r: AdminVoucherRow) {
    setOpening(r.id);
    setError(null);

    try {
      const pdfUrl = await createAdminVoucherSignedUrl(r.pdf_path);
      onOpen({
        id: r.id,
        pdfUrl,
        fileName: r.pdf_path.split("/").pop() || `Voucher_${r.numero}.pdf`,
      });
    } catch {
      setError(t("vouchers.history.openError"));
    } finally {
      setOpening(null);
    }
  }

  async function deleteRow(r: AdminVoucherRow) {
    if (!window.confirm(t("vouchers.messages.deleteConfirmation"))) return;
    setDeleting(r.id);
    setError(null);
    try {
      await deleteAdminVoucher(r.id);
      setRows((prev) => prev?.filter((x) => x.id !== r.id) ?? prev);
      onDeleted(r.id);
    } catch {
      setError(t("vouchers.messages.deleteError"));
    } finally {
      setDeleting(null);
    }
  }

  return (
    <div
      className={`${SURFACE} border border-base-content/10 rounded-2xl p-5 shadow-sm`}
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="text-xs font-bold opacity-40 uppercase tracking-widest">
          {t("vouchers.history.title")}
        </h2>
        <div className="ml-auto flex items-center gap-2">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="input input-bordered input-sm"
            aria-label={t("vouchers.history.monthLabel")}
          />
          {month && (
            <button
              type="button"
              onClick={() => setMonth("")}
              className="btn btn-ghost btn-xs"
            >
              {t("vouchers.history.showAll")}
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
            ? t("vouchers.history.noneInMonth")
            : t("vouchers.history.noneYet")}
        </p>
      ) : (
        <ul className="flex flex-col">
          {rows.map((r) => (
            <li
              key={r.id}
              className="flex items-center gap-1 border-b border-base-content/5 last:border-none"
            >
              <button
                type="button"
                onClick={() => openRow(r)}
                disabled={opening === r.id || deleting === r.id}
                className="flex-1 min-w-0 flex items-center gap-3 py-2.5 text-left hover:bg-base-content/[0.03] disabled:opacity-50"
              >
                <FileText size={16} className="opacity-40 shrink-0" />

                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-semibold truncate">
                    {r.empresa}
                  </span>
                  <span className="block text-xs opacity-50 truncate">
                    {r.doc_numero} · {r.exp} ·{" "}
                    {new Date(r.created_at).toLocaleDateString(i18n.language)}
                  </span>
                </span>

                <span className="text-sm font-semibold shrink-0">
                  {Number(r.total).toFixed(2)} €
                </span>
              </button>

              <button
                type="button"
                onClick={() => deleteRow(r)}
                disabled={deleting === r.id}
                className="btn btn-ghost btn-xs btn-square text-red-500 disabled:opacity-40"
                aria-label={t("vouchers.history.deleteVoucher")}
                title={t("vouchers.history.deleteVoucher")}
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
    </div>
  );
}
