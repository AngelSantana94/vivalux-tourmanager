import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  fetchCurrentGuideId,
  uploadTourAttachment,
} from "../../../shared/domain/tours";
import { fetchGuideToursOfDay } from "../services/voucher.adapter";
import { fileNameOf, todayBrussels } from "./voucherFile";
import type { TourOption, VoucherView } from "./types";

interface Options {
  voucher: VoucherView;
  onDelete?: () => Promise<void>;
}

// Acciones del modal de un voucher: descargar, compartir, borrar y añadirlo a
// uno de los tours de hoy del guía.
export function useVoucherModal({ voucher, onDelete }: Options) {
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
        const data = await fetchGuideToursOfDay(guideId, todayBrussels());

        const opts: TourOption[] = data
          .filter((r) => r.status !== "Cancelado")
          .map((r) => {
            const mine = (
              r.voucher_photo_url as Record<string, unknown> | null
            )?.[guideId];
            const finished =
              r.completed_at != null || r.status === "Finalizado";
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

  return {
    view,
    setView,
    tours,
    noGuide,
    selected,
    setSelected,
    busy,
    deleting,
    msg,
    selectedOpt,
    handleDownload,
    handleShare,
    handleDelete,
    handleAddToTour,
  };
}
