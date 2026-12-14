import { Plus, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import Campo from "./Campo";
import Seccion from "./Seccion";
import { MAX_ITEMS } from "./constants";
import type { Descripcion } from "./types";

interface Props {
  items: Descripcion[];
  total: number;
  onUpdate: (i: number, campo: keyof Descripcion, valor: string) => void;
  onRemove: (i: number) => void;
  onAdd: () => void;
}

// Descripciones del voucher (hasta MAX_ITEMS) y su total.
export default function ItemsSection({
  items,
  total,
  onUpdate,
  onRemove,
  onAdd,
}: Props) {
  const { t } = useTranslation("billing");

  return (
    <Seccion titulo={t("vouchers.sections.description")}>
      {items.map((it, i) => (
        <div key={i} className="grid grid-cols-[1fr_7rem_2rem] gap-2 items-end">
          <Campo
            label={
              i === 0
                ? t("vouchers.description.description")
                : t("vouchers.description.descriptionNumber", {
                    number: i + 1,
                  })
            }
            value={it.texto}
            onChange={(v) => onUpdate(i, "texto", v)}
            maxLength={90}
          />

          <Campo
            label={t("vouchers.description.amount")}
            value={it.importe}
            onChange={(v) => onUpdate(i, "importe", v)}
            type="number"
          />

          {i > 0 ? (
            <button
              type="button"
              onClick={() => onRemove(i)}
              className="btn btn-ghost btn-sm btn-square mb-1"
              aria-label={t("vouchers.description.remove")}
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
        disabled={items.length >= MAX_ITEMS}
        className="btn btn-sm btn-ghost gap-1.5 self-start disabled:opacity-30"
      >
        <Plus size={14} />

        {t("vouchers.description.add")}

        <span className="opacity-50">
          ({items.length}/{MAX_ITEMS})
        </span>
      </button>

      <div className="flex items-center justify-between border-t border-base-content/10 pt-3">
        <span className="text-sm font-bold">
          {t("vouchers.description.total")}
        </span>

        <span className="text-sm font-bold">{total.toFixed(2)} €</span>
      </div>
    </Seccion>
  );
}
