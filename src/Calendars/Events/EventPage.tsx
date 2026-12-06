import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Globe } from "lucide-react";
import EventHeader from "./EventHeader";
import { TourStatusBadge } from "../TourStatusBadge";
import EventBody, { type RadioDraft } from "./EventBody";
import LanguageFlag from "./LanguageFlag";
import { providerCardStyle } from "../ProviderColors";
import {
  fetchTourRadios,
  periodLabel,
  saveTourRadios,
  TOUR_PERIODS,
  type GuideSlot,
  type TourPeriod,
} from "../Services/Supabase.adapter";
import type { CalendarEvent } from "../CreateEventModal";
import { useAuth } from "../../login/AuthContext";

// AM / PM / NT / FULLDAY (la lista y las etiquetas viven en el adapter).
export type Period = TourPeriod;

export const PERIODS: { value: Period; label: string }[] = TOUR_PERIODS.map(
  (p) => ({ value: p, label: periodLabel(p) }),
);

// Estados que la coordinadora puede elegir a mano.
// ★ ADMIN — "Finalizado" ahora está en la lista: el botón de finalizar de los
// guías sigue exigiendo pax y voucher, pero la coordinadora puede forzarlo
// desde aquí (guía sin conexión, móvil perdido, etc.). El trigger
// tours_sync_completed_at de la BD mantiene completed_at coherente con el
// estado, tanto al finalizar como al reabrir.
const STATUS_OPTIONS: string[] = [
  "Pendiente",
  "Confirmado",
  "Cancelado",
  "Finalizado",
];

export interface TourFormState {
  tour_type: string;
  date: string;
  city: string;
  language: string | null;
  pax: number;
  meeting_point: string;
  notes: string;
  provider_id: string | null;
  tour_operator_id: string | null;
  tour_leader_id: string | null;
  tour_leader_phone: string | null;
  // Hora de llegada (todos los tours) y columnas de la Agenda de Bruselas.
  // Texto; "" = vacío (al guardar se convierte en null).
  arrival_time: string;
  visita_o_tour: string;
  almuerzo: string;
  cena: string;
  transporte: string;
  contacto_transporte: string;
}

export type UpdateTourFn = (
  id: string,
  data: Partial<{
    tour_type: string;
    date: string;
    start_time: string;
    end_time: string;
    city: string;
    language: string | null;
    pax: number;
    meeting_point: string;
    status: string;
    notes: string;
    period: string;
    provider_id: string | null;
    tour_operator_id: string | null;
    tour_leader_id: string | null;
    tour_leader_phone: string | null;
    arrival_time: string | null;
    visita_o_tour: string | null;
    almuerzo: string | null;
    cena: string | null;
    transporte: string | null;
    contacto_transporte: string | null;
  }>,
) => Promise<void>;

interface EventPageProps {
  event: CalendarEvent;
  onBack: () => void;
  // Borrado del tour (solo admin). Debe lanzar el error si falla, para que
  // aquí se muestre el alert. Si el padre no lo pasa, el botón no aparece.
  onDelete?: (eventId: string) => void | Promise<void>;
  onUpdate: UpdateTourFn;
  onAssignGuide: (
    tourId: string,
    guideId: string,
    slot: GuideSlot,
  ) => Promise<void>;
  onUnassignGuide: (tourId: string, slot: GuideSlot) => Promise<void>;
}

function formatDateOnly(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es-ES", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// Misma asignación oficial que BoardWeek: cada provider_id tiene un color fijo.
const PROVIDER_ORDER: string[] = [
  "be3caa85-f4f2-4d3f-b089-bc4de92dbea4", // el más frecuente (564 tours)
  "4b751fd2-9c8a-483c-9eaf-db9d6d60549b", // 13 tours
  "f10434fa-147d-4a4f-9b19-1aff4cddc2bc", // 3 tours
];

const PROVIDER_COLORS = ["#4F46E5", "#EAB308", "#A78BFA"];

function getProviderColor(meta: Record<string, unknown>): string {
  const providerId =
    (meta.providerId as string | undefined) ??
    (meta.provider_id as string | undefined);

  if (!providerId) return "#334155";

  const providerIndex = PROVIDER_ORDER.indexOf(providerId);
  return providerIndex >= 0 ? PROVIDER_COLORS[providerIndex] : "#334155";
}

// ─── ¿PANTALLA DE MÓVIL? (mismo corte que el md: de Tailwind, 768px) ────────
const MOBILE_QUERY = "(max-width: 767px)";

function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(
    () =>
      typeof window !== "undefined" && window.matchMedia(MOBILE_QUERY).matches,
  );

  useEffect(() => {
    const mql = window.matchMedia(MOBILE_QUERY);
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    setIsMobile(mql.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  return isMobile;
}

// ─── CONFIRMACIÓN PARA CANCELAR ────────────────────────────────────────────
function ConfirmCancelDialog({
  onCancel,
  onConfirm,
  saving,
}: {
  onCancel: () => void;
  onConfirm: () => void;
  saving: boolean;
}) {
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
        onClick={onCancel}
      />
      <div className="relative w-full max-w-sm bg-base-100 rounded-2xl shadow-2xl p-5 flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 bg-amber-100 text-amber-700">
            <span className="text-lg">⚠️</span>
          </div>
          <div className="flex flex-col gap-1 pt-1">
            <h3 className="text-base font-bold leading-tight">Cancelar tour</h3>
            <p className="text-sm opacity-70 leading-snug">
              El tour quedará marcado como "Cancelado". Puedes reactivarlo
              cuando quieras.
            </p>
          </div>
        </div>
        <div className="flex gap-2 justify-end pt-1">
          <button
            onClick={onCancel}
            className="btn btn-sm btn-outline border-base-content/20"
          >
            Volver
          </button>
          <button
            onClick={onConfirm}
            disabled={saving}
            className="btn btn-sm btn-error text-white disabled:opacity-40"
          >
            {saving ? (
              <span className="loading loading-spinner loading-xs" />
            ) : (
              "Cancelar tour"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── CONFIRMACIÓN PARA ELIMINAR ────────────────────────────────────────────
function ConfirmDeleteDialog({
  tourName,
  onCancel,
  onConfirm,
  deleting,
}: {
  tourName: string;
  onCancel: () => void;
  onConfirm: () => void;
  deleting: boolean;
}) {
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
        onClick={deleting ? undefined : onCancel}
      />
      <div className="relative w-full max-w-sm bg-base-100 rounded-2xl shadow-2xl p-5 flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h3 className="text-base font-bold leading-tight">Eliminar tour</h3>
          <p className="text-sm opacity-70 leading-snug">
            Vas a eliminar "{tourName}" definitivamente, junto con sus
            asignaciones. Esta acción no se puede deshacer. Si solo quieres
            quitarlo del calendario, usa Cancelar tour.
          </p>
        </div>
        <div className="flex gap-2 justify-end pt-1">
          <button
            onClick={onCancel}
            disabled={deleting}
            className="btn btn-sm btn-outline border-base-content/20"
          >
            Volver
          </button>
          <button
            onClick={onConfirm}
            disabled={deleting}
            className="btn btn-sm bg-slate-900 text-white hover:bg-slate-800 border-slate-800 disabled:opacity-40"
          >
            {deleting ? (
              <span className="loading loading-spinner loading-xs" />
            ) : (
              "Eliminar"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function EventPage({
  event,
  onBack,
  onDelete,
  onUpdate,
  onAssignGuide,
  onUnassignGuide,
}: EventPageProps) {
  const { isAdmin } = useAuth();
  const isMobile = useIsMobile();
  const [editing, setEditing] = useState(false);
  const [, setSaving] = useState(false);
  const [savingStatus, setSavingStatus] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const meta = event.meta ?? {};
  const providerColor = getProviderColor(meta as Record<string, unknown>);
  const status = (meta.status as string) ?? "Confirmado";
  const isCancelled = status === "Cancelado";
  // Finalizado = campos del tour bloqueados (ajusta el texto si en tu BD se guarda distinto).
  const isFinalized = status === "Finalizado";

  // Eliminar: solo la coordinadora (también en tours finalizados) y solo si
  // el padre pasó onDelete.
  const canDelete = isAdmin && !!onDelete;

  // ★ ADMIN — solo la coordinadora cambia el estado, y puede hacerlo siempre,
  // también en un tour finalizado (para reabrirlo).
  const canEditStatus = isAdmin;
  // El selector solo aparece mientras se está editando.
  const showStatusSelect = editing && canEditStatus;
  // Si el tour tiene un estado que no está en la lista, se añade para que el
  // selector lo muestre bien en vez de saltar a otro.
  const statusOptions = STATUS_OPTIONS.includes(status)
    ? STATUS_OPTIONS
    : [...STATUS_OPTIONS, status];

  // ── Periodo (AM / PM / NT / FULLDAY) — reactivo, guarda al instante ─────
  const [period, setPeriod] = useState<Period>((meta.period as Period) ?? "NT");
  const [savingPeriod, setSavingPeriod] = useState(false);

  async function handlePeriodChange(value: Period) {
    const previous = period;
    setPeriod(value);
    setSavingPeriod(true);
    try {
      await onUpdate(event.id, { period: value });
    } catch {
      setPeriod(previous);
    } finally {
      setSavingPeriod(false);
    }
  }

  // ── Formulario general — se guarda de golpe al pulsar "Guardar" ────────
  const [form, setForm] = useState<TourFormState>({
    tour_type: event.tour,
    date: event.date,
    city: (meta.city as string) ?? "",
    language: (meta.language as string | null) ?? null,
    pax: (meta.pax as number) ?? 0,
    meeting_point: (meta.meetingPoint as string) ?? "",
    notes: (meta.notes as string) ?? "",
    provider_id: (meta.providerId as string) ?? null,
    tour_operator_id: (meta.operatorId as string) ?? null,
    tour_leader_id: (meta.tourLeaderId as string) ?? null,
    tour_leader_phone: (meta.leaderPhone as string) ?? null,
    arrival_time: (meta.arrivalTime as string | null) ?? "",
    visita_o_tour: (meta.visitaOTour as string | null) ?? "",
    almuerzo: (meta.almuerzo as string | null) ?? "",
    cena: (meta.cena as string | null) ?? "",
    transporte: (meta.transporte as string | null) ?? "",
    contacto_transporte: (meta.contactoTransporte as string | null) ?? "",
  });

  // ── Radios del tour — se guardan al pulsar "Guardar" ──
  const [radios, setRadios] = useState<RadioDraft[]>([]);

  async function loadRadios() {
    const rows = await fetchTourRadios(event.id);
    setRadios(
      rows.map((r) => ({
        key: crypto.randomUUID(),
        guideId: r.guideId,
        guideName: r.guideName,
        quantity: r.quantity,
      })),
    );
  }

  useEffect(() => {
    loadRadios().catch((err) => {
      console.error("Error cargando radios del tour:", err);
      setRadios([]);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event.id]);

  async function handleToggleEdit() {
    if (!editing) {
      setEditing(true);
      return;
    }
    setSaving(true);
    try {
      // La fecha no se edita: se excluye del guardado. Los textos vacíos se
      // guardan como null (como los deja el import del Sheet). Las columnas de
      // Bruselas solo se envían en tours de esa agenda.
      const {
        date,
        arrival_time,
        visita_o_tour,
        almuerzo,
        cena,
        transporte,
        contacto_transporte,
        ...rest
      } = form;
      void date;
      const blank = (v: string) => v.trim() || null;
      const isBruselas =
        String(meta.sheetSource ?? "").trim().toLowerCase() === "bruselas";
      await onUpdate(event.id, {
        ...rest,
        // La hora de llegada es de Brujas; en Bruselas va dentro del punto de encuentro.
        ...(!isBruselas ? { arrival_time: blank(arrival_time) } : {}),
        ...(isBruselas
          ? {
              visita_o_tour: blank(visita_o_tour),
              almuerzo: blank(almuerzo),
              cena: blank(cena),
              transporte: blank(transporte),
              contacto_transporte: blank(contacto_transporte),
            }
          : {}),
      });

      if (isAdmin) {
        await saveTourRadios(
          event.id,
          radios
            .filter((r) => r.guideId)
            .map((r) => ({
              guideId: r.guideId as string,
              quantity: r.quantity,
            })),
        );
        await loadRadios();
      }

      setEditing(false);
    } catch (err) {
      alert(err instanceof Error ? err.message : "No se pudo guardar el tour");
    } finally {
      setSaving(false);
    }
  }

  function handleToggleCancel() {
    if (isCancelled) {
      handleReactivate();
    } else {
      setConfirmCancelOpen(true);
    }
  }

  async function handleReactivate() {
    setSavingStatus(true);
    try {
      await onUpdate(event.id, { status: "Confirmado" });
    } finally {
      setSavingStatus(false);
    }
  }

  // Cambio de estado desde el selector (se aplica al instante, como el periodo).
  async function handleStatusChange(value: string) {
    if (!canEditStatus || value === status) return;

    // Cancelar mantiene su confirmación de siempre.
    if (value === "Cancelado") {
      setConfirmCancelOpen(true);
      return;
    }

    setSavingStatus(true);
    try {
      await onUpdate(event.id, { status: value });
    } finally {
      setSavingStatus(false);
    }
  }

  async function handleConfirmCancel() {
    setSavingStatus(true);
    try {
      await onUpdate(event.id, { status: "Cancelado" });
      setConfirmCancelOpen(false);
    } finally {
      setSavingStatus(false);
    }
  }

  // Borra el tour y vuelve al calendario. Si onDelete lanza error, se avisa
  // y el diálogo queda abierto para poder reintentar o volver.
  async function handleConfirmDelete() {
    if (!onDelete) return;
    setDeleting(true);
    try {
      await onDelete(event.id);
      setConfirmDeleteOpen(false);
      onBack();
    } catch (err) {
      alert(err instanceof Error ? err.message : "No se pudo eliminar el tour");
    } finally {
      setDeleting(false);
    }
  }

  const page = (
    // Móvil: pantalla completa por encima de todo (z-[999]).
    // md en adelante: exactamente como antes (en flujo, sin z).
    <div className="fixed inset-0 z-[999] flex flex-col bg-base-100 overflow-hidden md:static md:inset-auto md:z-auto md:h-full md:w-full md:bg-base-200/30">
      <EventHeader
        onBack={onBack}
        onEdit={handleToggleEdit}
        editing={editing}
        isCancelled={isCancelled}
        onToggleCancel={handleToggleCancel}
        togglingCancel={savingStatus}
        // ★ ADMIN — el bloqueo del header no aplica a la coordinadora: si no,
        // no podría entrar en edición para llegar al selector de estado y
        // reabrir un tour finalizado.
        locked={isFinalized && !isAdmin}
        onRequestDelete={
          canDelete ? () => setConfirmDeleteOpen(true) : undefined
        }
        deleting={deleting}
      />

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain md:overscroll-auto p-0 pb-[env(safe-area-inset-bottom)] md:p-5 flex flex-col gap-0 md:gap-4 max-w-6xl mx-auto w-full">
        {/* ── Banner ── */}
        <div className="shrink-0 md:rounded-2xl overflow-hidden md:shadow-sm md:border border-base-content/10">
          <div
            className="relative px-4 pt-4 pb-3 md:px-5 md:pt-5 md:pb-4 flex flex-col gap-2"
            style={providerCardStyle(
              (meta.providerName as string | null) ?? null,
              providerColor,
              (meta.sheetSource as string | null) ?? null,
            )}
          >
            {/* Estado: etiqueta con icono; selector solo al editar */}
            <div className="absolute top-3 right-4 md:top-4 md:right-5 flex items-center gap-2">
              {showStatusSelect ? (
                <>
                  {savingStatus && (
                    <span className="loading loading-spinner loading-xs text-white" />
                  )}
                  <select
                    value={status}
                    disabled={savingStatus}
                    onChange={(e) => handleStatusChange(e.target.value)}
                    aria-label="Estado del tour"
                    className="select select-bordered select-xs font-bold bg-white/90 text-slate-900 disabled:opacity-40"
                  >
                    {statusOptions.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                <TourStatusBadge status={status} />
              )}
            </div>

            <div className="flex items-center gap-3">
              {/* Bandera del idioma del tour (dinámica). Sin idioma o idioma
                  desconocido: icono neutro, ya no se asume España. */}
              <div className="w-11 h-11 rounded-full bg-white/15 border border-white/20 flex items-center justify-center shrink-0 overflow-hidden">
                {(() => {
                  const language =
                    form.language ?? (meta.language as string | null) ?? null;
                  return (
                    <LanguageFlag
                      language={language}
                      className="w-full h-full"
                      cover
                      max={1}
                      fallback={<Globe size={20} className="text-white/70" />}
                    />
                  );
                })()}
              </div>

              <div className="flex flex-col min-w-0 pr-28 md:pr-24">
                <h1 className="text-lg font-black text-white leading-tight truncate uppercase">
                  {event.tour}
                </h1>

                {/* La fecha es solo lectura: no se puede cambiar desde aquí. */}
                <span className="text-sm text-white/70 capitalize">
                  {formatDateOnly(event.date)}
                </span>

                <span className="text-[11px] text-white/40 font-mono mt-0.5">
                  ID: {(meta.serviceId as string) || event.id}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 mt-1">
              <span className="text-[10px] font-bold text-white/60 uppercase tracking-widest">
                Periodo
              </span>

              <select
                value={period}
                disabled={savingPeriod || !isAdmin || isFinalized}
                onChange={(e) => handlePeriodChange(e.target.value as Period)}
                className="select select-bordered select-xs font-bold bg-white/90 disabled:opacity-40"
              >
                {PERIODS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>

              {savingPeriod && (
                <span className="loading loading-spinner loading-xs text-white" />
              )}
            </div>
          </div>

          <EventBody
            event={event}
            form={form}
            setForm={setForm}
            editing={editing}
            onAssignGuide={onAssignGuide}
            onUnassignGuide={onUnassignGuide}
            radios={radios}
            onRadiosChange={setRadios}
          />
        </div>
      </div>

      {confirmCancelOpen && (
        <ConfirmCancelDialog
          saving={savingStatus}
          onCancel={() => setConfirmCancelOpen(false)}
          onConfirm={handleConfirmCancel}
        />
      )}
      {confirmDeleteOpen && (
        <ConfirmDeleteDialog
          tourName={event.tour}
          deleting={deleting}
          onCancel={() => setConfirmDeleteOpen(false)}
          onConfirm={handleConfirmDelete}
        />
      )}
    </div>
  );

  // En móvil se pinta directamente en <body>: así ningún ancestro del
  // calendario (con su z-index o su overflow) puede taparlo ni recortarlo.
  return isMobile && typeof document !== "undefined"
    ? createPortal(page, document.body)
    : page;
}