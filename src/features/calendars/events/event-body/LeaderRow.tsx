import { Mail } from "lucide-react";
import { useTranslation } from "react-i18next";
import WhatsAppIcon from "../../../../shared/ui/WhatsAppIcon";
import type { TourFormState } from "../types";
import InfoRow from "./InfoRow";
import { formatPhoneDisplay, phoneToWhatsappDigits } from "./helpers";
import type { NamedRef, SetForm } from "./types";

type Leader = NamedRef & { phone: string | null };

// Fila del guía correo / acompañante: en lectura, nombre + WhatsApp; en
// edición, selector (agrupado por "trabaja con este operador") + teléfono.
export default function LeaderRow({
  label,
  leaderName,
  metaPhone,
  form,
  setForm,
  editing,
  tourLeaders,
  leaderOperators,
}: {
  label: string;
  leaderName: string | null;
  metaPhone: string | null | undefined;
  form: TourFormState;
  setForm: SetForm;
  editing: boolean;
  tourLeaders: Leader[];
  leaderOperators: Map<string, Set<string>>;
}) {
  const { t } = useTranslation("eventBody");

  const phoneDisplay = formatPhoneDisplay(form.tour_leader_phone ?? metaPhone);
  const whatsappDigits = phoneToWhatsappDigits(metaPhone);

  function handleChange(id: string) {
    const leader = tourLeaders.find((l) => l.id === id);
    setForm((f) => ({
      ...f,
      tour_leader_id: id || null,
      tour_leader_phone: leader?.phone ?? f.tour_leader_phone,
    }));
  }

  const currentOperator = form.tour_operator_id;
  const withOperator = currentOperator
    ? tourLeaders.filter((l) => leaderOperators.get(l.id)?.has(currentOperator))
    : [];
  const rest = currentOperator
    ? tourLeaders.filter((l) => !withOperator.includes(l))
    : [];

  const option = (l: Leader) => (
    <option key={l.id} value={l.id}>
      {l.name}
    </option>
  );

  return (
    <InfoRow
      icon={<Mail size={16} />}
      iconBg="bg-sky-100"
      iconColor="text-sky-600"
      label={label}
      stackOnMobile
      value={leaderName}
      editing={editing}
      editField={
        <div className="flex flex-col sm:flex-row gap-2 flex-1 w-full min-w-0">
          <select
            value={form.tour_leader_id ?? ""}
            onChange={(e) => handleChange(e.target.value)}
            className="select select-bordered select-sm flex-1 w-full min-h-10 rounded-xl bg-base-100"
          >
            <option value="">{t("unassigned")}</option>
            {!currentOperator ? (
              tourLeaders.map(option)
            ) : (
              <>
                {withOperator.length > 0 && (
                  <optgroup label={t("tourInfo.worksWithOperator")}>
                    {withOperator.map(option)}
                  </optgroup>
                )}
                {rest.length > 0 && (
                  <optgroup label={t("tourInfo.otherCouriers")}>
                    {rest.map(option)}
                  </optgroup>
                )}
              </>
            )}
          </select>
          <input
            type="text"
            placeholder={t("tourInfo.phonePlaceholder")}
            value={form.tour_leader_phone ?? ""}
            onChange={(e) =>
              setForm((f) => ({ ...f, tour_leader_phone: e.target.value }))
            }
            className="input input-bordered input-sm w-full sm:w-40 min-h-10 rounded-xl bg-base-100"
          />
        </div>
      }
      extra={
        whatsappDigits && (
          <a
            href={`https://wa.me/${whatsappDigits}`}
            target="_blank"
            rel="noopener noreferrer"
            title={
              phoneDisplay
                ? t("tourInfo.whatsappContactWithPhone", { phone: phoneDisplay })
                : t("tourInfo.whatsappContact")
            }
            aria-label={t("tourInfo.whatsappContact")}
            className="flex items-center gap-2 group"
          >
            {phoneDisplay && (
              <span className="text-xs font-semibold text-base-content/65 group-hover:text-base-content transition-colors">
                {phoneDisplay}
              </span>
            )}
            <span className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0 group-hover:bg-emerald-100 active:scale-95 transition">
              <WhatsAppIcon size={15} />
            </span>
          </a>
        )
      }
    />
  );
}
