import { useState, type ReactNode } from "react";
import { Check, Mail, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { GuideRef, SlotAssignment } from "../../../../shared/domain/tours";
import useGuideAvatars from "../../../../shared/hooks/useGuideAvatars";
import WhatsAppIcon from "../../../../shared/ui/WhatsAppIcon";
import { phoneToWhatsappDigits } from "./helpers";
import GuideSlotEmpty from "./GuideSlotEmpty";
import StatusBadge from "./StatusBadge";
import type { GuideFull } from "./types";

const ACTION_BTN =
  "btn btn-md sm:btn-xs h-auto min-h-12 sm:min-h-6 py-2 sm:py-0.5 flex-1 sm:flex-none rounded-xl sm:rounded-lg gap-1.5 text-center leading-tight whitespace-normal sm:whitespace-nowrap font-semibold shadow-sm sm:shadow-none active:scale-[0.97] transition-transform";

// ─── FILA DE GUÍA (titular / back-up) ───────────────────────────────────────
// Con guía: tarjeta con foto (o inicial), nombre, WhatsApp, estado, acciones y,
// DENTRO de la misma tarjeta, su facturación (`billingPanel`: la admin lo ve en
// todas las filas; un guía, solo en la suya y en solo lectura).
// Sin guía: ver GuideSlotEmpty.
//
// Confirmación: si el guía asignado es quien está viendo la pantalla (`isMine`)
// y su asignación está pendiente, ve Aceptar / Rechazar en vez de la X.
// `canManage`: solo la coordinadora y solo si el tour NO está finalizado.
// `inviteSent`: viene de tour_assignments.invite_sent_at (base de datos).
// Móvil: los botones van en fila propia, a todo el ancho; en escritorio (sm+)
// van a la derecha, compactos.
export default function GuideSlotRow({
  label,
  addLabel,
  showAdd,
  tourLanguage,
  current,
  guides,
  loading,
  assignment,
  isMine,
  rejectedName,
  canAdminConfirm,
  canManage,
  onAssign,
  onUnassign,
  onRespond,
  onAdminConfirm,
  onSendInvite,
  inviteSent,
  billingPanel,
}: {
  label: string;
  /** Texto del botón de añadir ("Añadir guía titular", "Añadir back-up 1"…). */
  addLabel: string;
  /** ¿Es el siguiente puesto libre? Solo ese enseña el botón de añadir. */
  showAdd: boolean;
  tourLanguage: string | null;
  current: GuideRef | null;
  guides: GuideFull[];
  loading?: boolean;
  assignment?: SlotAssignment;
  isMine: boolean;
  rejectedName: string | null;
  onAssign: (guideId: string) => Promise<void>;
  onUnassign: () => Promise<void>;
  canAdminConfirm: boolean;
  canManage: boolean;
  onRespond: (assignmentId: string, accept: boolean) => Promise<void>;
  onAdminConfirm: (assignmentId: string) => Promise<void>;
  onSendInvite: (assignmentId: string) => Promise<void>;
  inviteSent: boolean;
  billingPanel?: ReactNode;
}) {
  const { t } = useTranslation("eventBody");
  const [saving, setSaving] = useState(false);
  const [photoBroken, setPhotoBroken] = useState(false);
  const avatars = useGuideAvatars(current ? [current.id] : []);
  const photo = current ? (avatars[current.id] ?? null) : null;

  async function run(fn: () => Promise<void>) {
    setSaving(true);
    try {
      await fn();
    } catch (err) {
      alert(err instanceof Error ? err.message : t("errors.unexpected"));
    } finally {
      setSaving(false);
    }
  }

  // ── Puesto libre ────────────────────────────────────────────────────────
  if (!current) {
    return (
      <GuideSlotEmpty
        addLabel={addLabel}
        showAdd={showAdd}
        canManage={canManage}
        rejected={assignment?.status === "rejected"}
        rejectedName={rejectedName}
        tourLanguage={tourLanguage}
        guides={guides}
        loading={loading}
        saving={saving}
        onAssign={(id) => void run(() => onAssign(id))}
      />
    );
  }

  // ── Puesto con guía ─────────────────────────────────────────────────────
  const handleRemove = () => run(() => onUnassign());
  const handleRespond = (accept: boolean) =>
    assignment ? run(() => onRespond(assignment.id, accept)) : undefined;
  const handleAdminConfirm = () =>
    assignment ? run(() => onAdminConfirm(assignment.id)) : undefined;

  const canRespond = isMine && assignment?.status === "pending";
  const showAdminConfirm =
    canManage && canAdminConfirm && !isMine && assignment?.status === "pending";
  const showInvite = canManage && assignment?.status === "pending";
  const guideWhatsapp = phoneToWhatsappDigits(current.phone);
  const hasActions = canRespond || canManage;

  return (
    <div className="rounded-2xl border border-base-content/10 bg-base-100 [html[data-theme='light']_&]:bg-white shadow-sm overflow-hidden">
      <div className="flex flex-wrap sm:flex-nowrap items-start sm:items-center gap-x-3 gap-y-3 px-3 sm:px-4 py-3.5">
        <span className="w-11 h-11 rounded-full overflow-hidden shrink-0 flex items-center justify-center bg-indigo-50 text-indigo-600 text-base font-bold ring-1 ring-black/5">
          {photo && !photoBroken ? (
            <img
              src={photo}
              alt=""
              className="w-full h-full object-cover"
              onError={() => setPhotoBroken(true)}
            />
          ) : (
            current.name.trim().charAt(0).toUpperCase()
          )}
        </span>

        <div className="flex flex-col items-start gap-0.5 min-w-0 flex-1">
          <span className="text-[10px] font-bold opacity-40 uppercase tracking-[0.08em]">
            {label}
          </span>
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <span className="text-sm font-bold break-words">
              {current.name}
            </span>
            {guideWhatsapp && (
              <a
                href={`https://wa.me/${guideWhatsapp}`}
                target="_blank"
                rel="noopener noreferrer"
                title={t("guideRow.whatsappTitle", { name: current.name })}
                aria-label={t("guideRow.whatsappAria", { name: current.name })}
                className="w-8 h-8 sm:w-7 sm:h-7 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0 hover:bg-emerald-100 active:scale-95 transition"
              >
                <WhatsAppIcon size={15} />
              </a>
            )}
            {assignment && <StatusBadge status={assignment.status} />}
          </div>
        </div>

        {hasActions && (
          <div className="basis-full sm:basis-auto w-full sm:w-auto flex items-center gap-2 sm:gap-1 sm:ml-auto shrink-0">
            {showInvite &&
              assignment &&
              (inviteSent ? (
                <span
                  role="status"
                  className={`${ACTION_BTN} btn-outline btn-success pointer-events-none`}
                >
                  <Check size={16} className="sm:hidden" />
                  <Check size={12} className="hidden sm:block" />
                  {t("guideRow.emailSent", { defaultValue: "Email enviado" })}
                </span>
              ) : (
                <button
                  onClick={() => run(() => onSendInvite(assignment.id))}
                  disabled={saving}
                  className={`${ACTION_BTN} btn-outline`}
                >
                  <Mail size={16} className="sm:hidden" />
                  <Mail size={12} className="hidden sm:block" />
                  {t("guideRow.sendInvite")}
                </button>
              ))}

            {canRespond && (
              <>
                <button
                  onClick={() => handleRespond(true)}
                  disabled={saving}
                  className={`${ACTION_BTN} btn-success`}
                >
                  {t("guideRow.accept")}
                </button>
                <button
                  onClick={() => handleRespond(false)}
                  disabled={saving}
                  className={`${ACTION_BTN} btn-outline btn-error`}
                >
                  {t("guideRow.reject")}
                </button>
              </>
            )}

            {!canRespond && showAdminConfirm && (
              <button
                onClick={handleAdminConfirm}
                disabled={saving}
                className={`${ACTION_BTN} btn-success`}
              >
                {t("guideRow.confirm")}
              </button>
            )}

            {!canRespond && canManage && (
              <button
                onClick={handleRemove}
                disabled={saving}
                className="btn btn-md sm:btn-xs btn-square btn-ghost rounded-xl sm:rounded-lg border border-base-content/15 sm:border-transparent active:scale-95 transition-transform shrink-0 disabled:opacity-40"
                aria-label={t("guideRow.remove", { label })}
              >
                <X size={18} className="sm:hidden" />
                <X size={14} className="hidden sm:block" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Facturación: dentro de la tarjeta de este guía */}
      {billingPanel}
    </div>
  );
}
