import { useState } from "react";
import {
  Building2,
  ChevronDown,
  Clock,
  Loader2,
  Mail,
  MapPin,
  Pencil,
  StickyNote,
  Tag,
  Truck,
  Users,
} from "lucide-react";
import {
  TourStatusBadge,
  adminConfirmAssignment,
  type CalendarEvent,
  type SlotMetaKey,
  type TourMeta,
} from "../../../shared/domain/tours";
import WhatsAppIcon from "../../../shared/ui/WhatsAppIcon";
import spainFlag from "../../../assets/lenguage-logos/spainFlag.png";
import { dayOf, isFinalized } from "../agenda";
import { ASSIGNMENT_LABEL, SLOTS } from "../constants";
import { shortDate, toISODate } from "../dates";
import { cardColor } from "../providerColor";
import DetailRow from "./DetailRow";
import TourEditForm from "./TourEditForm";

// Tarjeta de tour: cabecera de color del proveedor y detalle desplegable con
// los guías (confirmar asignaciones pendientes) y el botón de editar.
export default function TourCard({
  event,
  onChanged,
}: {
  event: CalendarEvent;
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const meta: TourMeta = event.meta ?? {};

  const day = dayOf(event);
  const isPast = day < toISODate(new Date());
  const pax = meta.pax ?? 0;
  const operatorName = meta.operatorName ?? "Sin operador";
  const providerName = meta.providerName ?? null;
  const status = meta.status ?? null;
  const period = meta.period ?? "NT";
  const leaderPhone = meta.leaderPhone ?? null;
  const leaderDigits = leaderPhone ? leaderPhone.replace(/\D/g, "") : "";
  const assignments: NonNullable<TourMeta["assignments"]> =
    meta.assignments ?? {};
  const locked = isFinalized(event);

  const confirmAssignment = async (assignmentId: string) => {
    setConfirming(assignmentId);
    setActionError(null);
    try {
      await adminConfirmAssignment(assignmentId);
      onChanged();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "No se pudo confirmar.",
      );
    } finally {
      setConfirming(null);
    }
  };

  return (
    <div
      className={[
        "rounded-xl overflow-hidden shadow-md border border-base-content/10",
        isPast ? "opacity-70" : "",
      ].join(" ")}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full text-left px-3 py-2.5 flex flex-col gap-1.5 text-white active:brightness-95 transition-[filter]"
        style={{ backgroundColor: cardColor(meta.providerId as string) }}
      >
        <div className="flex items-center justify-between gap-2 w-full">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <img
              src={spainFlag}
              alt="ES"
              className="w-5 h-5 rounded-full shrink-0 object-cover border border-white/20"
            />
            <span className="text-[13px] font-bold truncate">
              {operatorName}
            </span>
          </div>
          {pax > 0 && (
            <span className="text-xs font-bold shrink-0 opacity-90">
              pax: {pax}
            </span>
          )}
          <ChevronDown
            size={16}
            className={[
              "shrink-0 transition-transform duration-200",
              open ? "rotate-180" : "",
            ].join(" ")}
          />
        </div>

        <div className="flex items-center justify-between gap-2 w-full">
          <span className="text-[11px] truncate min-w-0 flex-1 opacity-85">
            {shortDate(day)} · {period} · {event.tour}
          </span>
          {status && (
            <TourStatusBadge
              status={status}
              size="sm"
              className="ring-1 ring-white/80"
            />
          )}
        </div>
      </button>

      {open && (
        <div className="bg-base-100 text-base-content px-3 py-1.5">
          {editing ? (
            <TourEditForm
              tourId={event.id}
              onCancel={() => setEditing(false)}
              onSaved={() => {
                setEditing(false);
                onChanged();
              }}
            />
          ) : (
            <>
              <DetailRow icon={<Truck size={14} />} label="Proveedor">
                {providerName ?? "—"}
              </DetailRow>
              <DetailRow icon={<Building2 size={14} />} label="Operador">
                {meta.operatorName ?? "—"}
              </DetailRow>
              <DetailRow icon={<Tag size={14} />} label="Tipo de tour">
                {event.tour || "—"}
              </DetailRow>
              <DetailRow icon={<MapPin size={14} />} label="Punto encuentro">
                {meta.meetingPoint ?? "—"}
              </DetailRow>
              <DetailRow icon={<Mail size={14} />} label="Guía correo">
                <span className="inline-flex items-center gap-2 flex-wrap">
                  {meta.tourLeaderName ?? "—"}
                  {leaderPhone && (
                    <>
                      <span className="opacity-60">+{leaderPhone.trim()}</span>
                      {leaderDigits && (
                        <a
                          href={`https://wa.me/${leaderDigits}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Contactar por WhatsApp"
                          className="w-6 h-6 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center"
                        >
                          <WhatsAppIcon size={13} />
                        </a>
                      )}
                    </>
                  )}
                </span>
              </DetailRow>
              <DetailRow icon={<StickyNote size={14} />} label="Observaciones">
                {meta.notes || "Sin notas"}
              </DetailRow>
              <DetailRow icon={<Clock size={14} />} label="Pax">
                {pax}
              </DetailRow>
              <DetailRow icon={<Users size={14} />} label="Guías">
                <div className="flex flex-col gap-1.5">
                  {SLOTS.map(({ key, label, metaKey }) => {
                    const guide = meta[metaKey as SlotMetaKey] ?? null;
                    const a = assignments[key];
                    const badge = a ? ASSIGNMENT_LABEL[a.status] : null;
                    const canConfirm =
                      !!guide && !!a && a.status === "pending" && !locked;
                    return (
                      <div
                        key={key}
                        className="flex items-center gap-2 min-w-0"
                      >
                        <span className="opacity-50 w-[58px] shrink-0">
                          {label}
                        </span>
                        <span
                          className={[
                            "truncate",
                            guide ? "font-semibold" : "opacity-40",
                          ].join(" ")}
                        >
                          {guide?.name ?? "Sin asignar"}
                        </span>
                        {guide && badge && (
                          <span
                            className={`badge badge-xs ${badge[0]} shrink-0`}
                          >
                            {badge[1]}
                          </span>
                        )}
                        {canConfirm && a && (
                          <button
                            onClick={() => confirmAssignment(a.id)}
                            disabled={confirming === a.id}
                            className="btn btn-success btn-xs ml-auto shrink-0"
                          >
                            {confirming === a.id ? (
                              <Loader2 size={11} className="animate-spin" />
                            ) : (
                              "Confirmar"
                            )}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </DetailRow>

              {actionError && (
                <p className="text-xs text-error py-1">{actionError}</p>
              )}

              <div className="py-2 flex justify-end">
                {locked ? (
                  <span className="text-[11px] opacity-50">
                    Tour finalizado · edición bloqueada
                  </span>
                ) : (
                  <button
                    onClick={() => setEditing(true)}
                    className="btn btn-outline btn-xs gap-1"
                  >
                    <Pencil size={12} /> Editar tour
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
