import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Download } from "lucide-react";
import { downloadGuideBillingExcel } from "../services/billingExport";

export default function ExportExcelButton({
  month,
  guideId,
  guideName,
  disabled,
}: {
  month: string;
  guideId: string;
  guideName?: string | null;
  disabled?: boolean;
}) {
  const { t } = useTranslation("billing");
  const [busy, setBusy] = useState(false);

  const onClick = async () => {
    setBusy(true);
    try {
      await downloadGuideBillingExcel({ month, guideId, guideName });
    } catch (err) {
      console.error("Error exportando a Excel:", err);
      alert(
        err instanceof Error ? err.message : "No se pudo generar el Excel.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || busy}
      className="btn btn-sm btn-primary gap-2 sm:ml-auto"
    >
      {busy ? (
        <span className="loading loading-spinner loading-xs" />
      ) : (
        <Download size={14} />
      )}
      {t("export.button", { defaultValue: "Descargar Excel" })}
    </button>
  );
}
