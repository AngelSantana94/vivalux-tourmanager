import { Plus, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import Campo from "./Campo";
import Seccion from "./Seccion";
import { MAX_GUIDES } from "./constants";

interface Props {
  guides: string[];
  onUpdate: (i: number, valor: string) => void;
  onRemove: (i: number) => void;
  onAdd: () => void;
}

// Local guides del voucher (hasta MAX_GUIDES).
export default function GuidesSection({
  guides,
  onUpdate,
  onRemove,
  onAdd,
}: Props) {
  const { t } = useTranslation("billing");

  return (
    <Seccion titulo={t("vouchers.sections.localGuide")}>
      {guides.map((g, i) => (
        <div key={i} className="grid grid-cols-[1fr_2rem] gap-2 items-end">
          <Campo
            label={
              i === 0
                ? t("vouchers.localGuide.label")
                : t("vouchers.localGuide.number", { number: i + 1 })
            }
            value={g}
            onChange={(v) => onUpdate(i, v)}
            maxLength={60}
          />

          {i > 0 ? (
            <button
              type="button"
              onClick={() => onRemove(i)}
              className="btn btn-ghost btn-sm btn-square mb-1"
              aria-label={t("vouchers.localGuide.remove")}
            >
              <X size={14} />
            </button>
          ) : (
            <span />
          )}
        </div>
      ))}

      <button
        type="button"
        onClick={onAdd}
        disabled={guides.length >= MAX_GUIDES}
        className="btn btn-sm btn-ghost gap-1.5 self-start disabled:opacity-30"
      >
        <Plus size={14} />

        {t("vouchers.localGuide.add")}
      </button>
    </Seccion>
  );
}
