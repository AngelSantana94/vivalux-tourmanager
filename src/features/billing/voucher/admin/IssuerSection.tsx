import { useTranslation } from "react-i18next";
import type { Emisor } from "../../services/adminVoucher.adapter";
import Campo from "./Campo";
import Seccion from "./Seccion";

interface Props {
  emisor: Emisor;
  guardado: boolean;
  editando: boolean;
  onChange: (campo: keyof Emisor, valor: string) => void;
  onEdit: () => void;
}

// Bloque FROM: quién emite el voucher. Se guarda por cuenta.
export default function IssuerSection({
  emisor,
  guardado,
  editando,
  onChange,
  onEdit,
}: Props) {
  const { t } = useTranslation("billing");

  return (
    <Seccion titulo={t("vouchers.sections.from")}>
      {guardado && !editando ? (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-base-content/10 px-3 py-2 text-sm">
          <div className="min-w-0">
            <p className="font-bold truncate">{emisor.nombre}</p>

            <p className="opacity-60 truncate">BTW {emisor.btw}</p>

            <p className="opacity-60 truncate">{emisor.email}</p>

            <p className="opacity-60 truncate">{emisor.telefono}</p>

            <p className="opacity-60 truncate">{emisor.ciudad}</p>
          </div>

          <button
            type="button"
            onClick={onEdit}
            className="btn btn-ghost btn-xs shrink-0"
          >
            {t("vouchers.from.change")}
          </button>
        </div>
      ) : (
        <>
          <Campo
            label={t("vouchers.from.name")}
            value={emisor.nombre}
            onChange={(v) => onChange("nombre", v)}
          />

          <Campo
            label={t("vouchers.from.btw")}
            value={emisor.btw}
            onChange={(v) => onChange("btw", v)}
          />

          <Campo
            label={t("vouchers.from.email")}
            value={emisor.email}
            onChange={(v) => onChange("email", v)}
            type="email"
          />

          <Campo
            label={t("vouchers.from.phone")}
            value={emisor.telefono}
            onChange={(v) => onChange("telefono", v)}
            type="tel"
          />

          <Campo
            label={t("vouchers.from.city")}
            value={emisor.ciudad}
            onChange={(v) => onChange("ciudad", v)}
          />

          <p className="text-xs opacity-50">
            {t("vouchers.from.savedMessage")}
          </p>
        </>
      )}
    </Seccion>
  );
}
