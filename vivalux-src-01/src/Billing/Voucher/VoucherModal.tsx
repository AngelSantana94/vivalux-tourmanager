import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  Download,
  ExternalLink,
  FilePlus2,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { supabase } from "../../lib/supabaseClient";
import { fetchCurrentGuideId } from "../../Calendars/Services/Supabase.adapter"; // ← ajusta 
import { uploadTourAttachment } from "../../Calendars/Events/Services/TourAttachments.adapter"; // ← ajusta

export interface VoucherView {
  id: string;
  pdfUrl: string;
  numero: string;
  empresa: string;
}

interface Props {
  voucher: VoucherView;
  /** "history" oculta Añadir al tour y Borrar. */
  mode: "new" | "history";
  onClose: () => void;
  onDelete?: () => Promise<void>;
}

interface TourOption {
  id: string;
  label: string;
  locked: string | null; // motivo si no se puede añadir
  hasVoucher: boolean;
}

const safe = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

const fileNameOf = (v: VoucherView) =>
  `Voucher_${safe(v.empresa) || "Pago"}_${safe(v.numero)}.pdf`;

const todayBrussels = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels" }).format(
    new Date(),
  );

export default function VoucherModal({ voucher, mode, onClose, onDelete }: Props) {
  const { t } = useTranslation("billing");
  const [view, setView] = useState<"main" | "tours">("main");
  const [tours, setTours] = useState<TourOption[] | null>(null);
  const [noGuide, setNoGuide] = useState(false);
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function getFile(): Promise<File> {
    const res = await fetch(voucher.pdfUrl);
    const blob = await res.blob();
    return new File([blob], fileNameOf(voucher), { type: "application/pdf" });
  }

  async function handleDownload() {
    try {
      const file = await getFile();
      const url = URL.createObjectURL(file);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      window.open(voucher.pdfUrl, "_blank");
    }
  }

  async function handleShare() {
    try {
      const file = await getFile();
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: t("vouchers.messages.paymentVoucherTitle"),
          text: t("vouchers.messages.paymentVoucherText"),
        });
      } else if (navigator.share) {
        await navigator.share({
          title: t("vouchers.messages.paymentVoucherTitle"),
          url: voucher.pdfUrl,
        });
      } else {
        await navigator.clipboard.writeText(voucher.pdfUrl);
        alert(t("vouchers.messages.linkCopied"));
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") console.error(e);
    }
  }

  async function handleDelete() {
    if (!onDelete) return;
    if (!window.confirm(t("vouchers.messages.deleteConfirmation"))) return;
    setDeleting(true);
    try {
      await onDelete();
    } catch {
      setMsg({ ok: false, text: t("vouchers.messages.deleteError") });
    } finally {
      setDeleting(false);
    }
  }

  // Tours de hoy del guía logueado (titular o back-up)
  useEffect(() => {
    if (view !== "tours" || tours) return;
    (async () => {
      try {
        const guideId = await fetchCurrentGuideId();
        if (!guideId) {
          setNoGuide(true);
          return;
        }
        const { data, error } = await supabase
          .from("tours")
          .select(
            "id, tour_type, period, start_time, status, completed_at, voucher_photo_url",
          )
          .eq("date", todayBrussels())
          .or(
            [
              "guide_lead_id",
              "backup_1_id",
              "backup_2_id",
              "backup_3_id",
            ].map((c) => `${c}.eq.${guideId}`).join(","),
          );
        if (error) throw error;

        const opts: TourOption[] = (data ?? [])
          .filter((r) => r.status !== "Cancelado")
          .map((r) => {
            const mine = (r.voucher_photo_url as Record<string, unknown> | null)
              ?.[guideId];
            const finished = r.completed_at != null ||
              r.status === "Finalizado";
            return {
              id: r.id,
              label: `${r.tour_type ?? "Tour"} · ${
                r.start_time ? r.start_time.slice(0, 5) : r.period
              }`,
              locked: finished ? "Tour finalizado" : null,
              hasVoucher: Array.isArray(mine) && mine.length > 0,
            };
          });
        setTours(opts);
        const free = opts.filter((o) => !o.locked);
        if (free.length === 1) setSelected(free[0].id);
      } catch (e) {
        console.error(e);
        setTours([]);
        setMsg({ ok: false, text: "No se pudieron cargar tus tours." });
      }
    })();
  }, [view, tours]);

  async function handleAddToTour() {
    if (!selected) return;
    setBusy(true);
    setMsg(null);
    try {
      await uploadTourAttachment(selected, "voucher_photo", await getFile());
      setMsg({ ok: true, text: "Voucher añadido al tour." });
      setView("main");
    } catch (e) {
      setMsg({
        ok: false,
        text: e instanceof Error ? e.message : "No se pudo añadir el voucher.",
      });
    } finally {
      setBusy(false);
    }
  }

  const selectedOpt = tours?.find((o) => o.id === selected);

  return createPortal(
    <div className="fixed inset-0 z-[999] flex md:items-center md:justify-center md:bg-black/40 md:p-6">
      <div className="flex flex-col w-full h-full bg-base-100 md:h-auto md:max-h-[90vh] md:max-w-2xl md:rounded-2xl md:shadow-2xl overflow-hidden">
        {/* Cabecera */}
        <div className="flex items-center gap-2 px-4 py-3 border-b border-base-content/10 shrink-0">
          {view === "tours" ? (
            <button
              onClick={() => setView("main")}
              className="btn btn-ghost btn-sm gap-1"
            >
              <ArrowLeft size={16} /> Volver
            </button>
          ) : (
            <span className="text-sm font-bold truncate">
              {t("vouchers.generated")} · {voucher.numero}
            </span>
          )}
          <button
            onClick={onClose}
            className="btn btn-ghost btn-sm btn-square ml-auto"
            aria-label="Cerrar"
          >
            <X size={18} />
          </button>
        </div>

        {view === "main" ? (
          <>
            <div className="flex-1 min-h-0 md:h-[65vh] md:flex-none">
              <iframe
                src={voucher.pdfUrl}
                title={t("vouchers.generated")}
                className="w-full h-full"
              />
            </div>
            {msg && (
              <p
                className={`px-4 pt-3 text-sm ${
                  msg.ok ? "text-emerald-600" : "text-red-500"
                }`}
              >
                {msg.text}
              </p>
            )}
            <div className="flex flex-wrap gap-2 p-4 border-t border-base-content/10 shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {mode === "new" && (
                <button
                  onClick={() => setView("tours")}
                  className="btn btn-sm gap-2 bg-base-content text-base-100 border-none"
                >
                  <FilePlus2 size={14} />
                  {t("vouchers.actions.addToTour", "Añadir al tour")}
                </button>
              )}
              <button
                onClick={handleShare}
                className="btn btn-sm gap-2 bg-base-200 hover:bg-base-300 border-none"
              >
                <Share2 size={14} /> {t("vouchers.actions.share")}
              </button>
              <button
                onClick={handleDownload}
                className="btn btn-sm gap-2 bg-base-200 hover:bg-base-300 border-none"
              >
                <Download size={14} /> {t("vouchers.actions.download")}
              </button>
              <a
                href={voucher.pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm gap-2 bg-base-200 hover:bg-base-300 border-none md:hidden"
              >
                <ExternalLink size={14} /> Abrir
              </a>
              {mode === "new" && onDelete && (
                <button
                  onClick={handleDelete}
                  disabled={deleting}
                  className="btn btn-sm gap-2 btn-ghost text-red-500 ml-auto disabled:opacity-40"
                >
                  {deleting ? (
                    <span className="loading loading-spinner loading-xs" />
                  ) : (
                    <Trash2 size={14} />
                  )}
                  {t("vouchers.actions.delete")}
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="flex flex-col gap-4 p-4 flex-1 overflow-y-auto">
            <div>
              <h3 className="text-base font-bold">Añadir voucher al tour</h3>
              <p className="text-sm opacity-60">Tus tours de hoy</p>
            </div>

            {noGuide ? (
              <p className="text-sm opacity-70">
                Tu cuenta no está vinculada a ningún guía, así que no hay tours
                que mostrar.
              </p>
            ) : !tours ? (
              <span className="loading loading-spinner loading-sm" />
            ) : tours.length === 0 ? (
              <p className="text-sm opacity-70">No tienes tours hoy.</p>
            ) : (
              <select
                value={selected}
                onChange={(e) => setSelected(e.target.value)}
                className="select select-bordered w-full"
              >
                <option value="" disabled>
                  Elige un tour
                </option>
                {tours.map((o) => (
                  <option key={o.id} value={o.id} disabled={!!o.locked}>
                    {o.label}
                    {o.locked ? ` (${o.locked})` : ""}
                  </option>
                ))}
              </select>
            )}

            {selectedOpt?.hasVoucher && (
              <p className="text-xs text-warning">
                Ya tienes un voucher en este tour. Si confirmas, se añadirá otro.
              </p>
            )}
            {msg && !msg.ok && (
              <p className="text-sm text-red-500">{msg.text}</p>
            )}

            <button
              onClick={handleAddToTour}
              disabled={!selected || busy}
              className="btn bg-base-content text-base-100 border-none disabled:opacity-30"
            >
              {busy ? (
                <span className="loading loading-spinner loading-sm" />
              ) : (
                "Confirmar"
              )}
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}