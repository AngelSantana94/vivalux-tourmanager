import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import type { SupabaseClient } from "@supabase/supabase-js";
import i18next from "i18next";
import { useTranslation } from "react-i18next";
import {
  Compass,
  Building2,
  Tag,
  MapPin,
  Mail,
  StickyNote,
  Clock,
  Users,
  ChevronUp,
  ChevronDown,
  X,
  Lock,
  Camera,
  Plus,
  CalendarClock,
  MessageSquareText,
  Pencil,
  Loader2,
  Maximize2,
  Landmark,
  Languages,
  Ticket,
  Utensils,
  UtensilsCrossed,
  Bus,
  Phone,
  FileText,
  Download,
  ExternalLink,
  Trash2,
  Check,
  CalendarDays,
  type LucideIcon,
} from "lucide-react";
import {
  supabase,
  fetchAvailableGuideIdsForDate,
  fetchCurrentGuideId,
  fetchIsAdmin,
  isVisolumeProvider,
  VISOLUME_LANGUAGE,
  normalizePeriod,
  overlappingPeriods,
  respondToAssignment,
  adminConfirmAssignment,
  fetchTourComments,
  saveTourComment,
  type TourGuideComment,
  type AssignmentStatus,
  type GuideRef,
  type GuideSlot,
  type SlotAssignment,
} from "../Services/Supabase.adapter";
import {
  fetchTourAttachments,
  fetchTourGuides,
  type TourAttachmentsData,
  type TourGuide,
} from "./Services/TourAttachments.adapter";
import {
  useAttachmentRequirements,
  type AttachmentRequirements,
} from "./AttachmentRequirements";
import type { CalendarEvent } from "../CreateEventModal";
import type { TourFormState } from "./EventPage";
import GuidePickerModal, { type PickerGuide } from "./GuidePickerModal";
// Ajusta la ruta si UseGuideAvatar vive en otra carpeta.
import useGuideAvatars from "../UseGuideAvatar";
import LanguageFlag, { LANGUAGE_OPTIONS } from "./LanguageFlag";
import TourAttachments from "./TourAttachments";
import GuideBillingPanel, { useTourBillingPreview } from "./GuideBillingPanel";

// GuideRef + datos de perfil que usa el selector de guías (ciudad e idiomas).
type GuideFull = GuideRef & PickerGuide;

// Una fila de radios en edición: guía + cuántas radios aporta a este tour.
export interface RadioDraft {
  key: string;
  guideId: string | null;
  guideName: string;
  quantity: number;
}

interface EventBodyProps {
  event: CalendarEvent;
  form: TourFormState;
  setForm: React.Dispatch<React.SetStateAction<TourFormState>>;
  editing: boolean;
  onAssignGuide: (
    tourId: string,
    guideId: string,
    slot: GuideSlot,
  ) => Promise<void>;
  onUnassignGuide: (tourId: string, slot: GuideSlot) => Promise<void>;
  radios: RadioDraft[];
  onRadiosChange: (next: RadioDraft[]) => void;
}

interface NamedRef {
  id: string;
  name: string;
}

const SLOTS: {
  slot: GuideSlot;
  labelKey: "lead" | "backup1" | "backup2" | "backup3";
  metaKey: "guideLead" | "backup1" | "backup2" | "backup3";
}[] = [
  { slot: "guide_lead_id", labelKey: "lead", metaKey: "guideLead" },
  { slot: "backup_1_id", labelKey: "backup1", metaKey: "backup1" },
  { slot: "backup_2_id", labelKey: "backup2", metaKey: "backup2" },
  { slot: "backup_3_id", labelKey: "backup3", metaKey: "backup3" },
];

// Campos que solo tiene la Agenda de Bruselas. En sus tours se muestran SIEMPRE
// (aunque estén vacíos) y se pueden rellenar desde la app; en los de Brujas no
// se pintan. Los nombres son los de las columnas del Sheet (solo referencia).
type BruselasKey =
  | "visita_o_tour"
  | "almuerzo"
  | "cena"
  | "transporte"
  | "contacto_transporte";

const BRUSELAS_FIELDS: {
  key: BruselasKey;
  icon: LucideIcon;
  iconBg: string;
  iconColor: string;
  i18n: string;
  label: string;
  rows: number;
}[] = [
  {
    key: "visita_o_tour",
    icon: Ticket,
    iconBg: "bg-rose-100",
    iconColor: "text-rose-600",
    i18n: "tourInfo.visit",
    label: "Visita o tour",
    rows: 6,
  },
  {
    key: "almuerzo",
    icon: Utensils,
    iconBg: "bg-lime-100",
    iconColor: "text-lime-700",
    i18n: "tourInfo.lunch",
    label: "Almuerzo",
    rows: 3,
  },
  {
    key: "cena",
    icon: UtensilsCrossed,
    iconBg: "bg-fuchsia-100",
    iconColor: "text-fuchsia-600",
    i18n: "tourInfo.dinner",
    label: "Cena",
    rows: 3,
  },
  {
    key: "transporte",
    icon: Bus,
    iconBg: "bg-indigo-100",
    iconColor: "text-indigo-600",
    i18n: "tourInfo.transport",
    label: "Transporte",
    rows: 3,
  },
  {
    key: "contacto_transporte",
    icon: Phone,
    iconBg: "bg-stone-100",
    iconColor: "text-stone-600",
    i18n: "tourInfo.transportContact",
    label: "Contacto transporte",
    rows: 3,
  },
];

// Siempre viene con prefijo de país, sin "+" y con espacios: "34 600 39 43 03"
function formatPhoneDisplay(raw: string | null | undefined): string | null {
  if (!raw) return null;
  return `+${raw.trim()}`;
}

function phoneToWhatsappDigits(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  return digits || null;
}

// ─── ICONO WHATSAPP (SVG inline) ────────────────────────────────────────────
function WhatsappIcon() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor">
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.29-1.39a9.9 9.9 0 0 0 4.75 1.21h.01c5.46 0 9.9-4.45 9.9-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2m0 1.8a8.1 8.1 0 0 1 5.76 2.39 8.1 8.1 0 0 1 2.38 5.72c0 4.48-3.66 8.12-8.15 8.12a8.1 8.1 0 0 1-4.13-1.13l-.3-.17-3.14.82.84-3.06-.19-.32a8.07 8.07 0 0 1-1.24-4.31c0-4.48 3.65-8.06 8.17-8.06M8.53 7.33c-.16 0-.43.06-.66.31-.22.25-.86.84-.86 2.05 0 1.21.88 2.38 1 2.55.12.16 1.72 2.7 4.24 3.68 2.1.82 2.53.66 2.99.62.46-.04 1.47-.6 1.68-1.18.2-.58.2-1.08.14-1.18-.06-.1-.22-.16-.46-.28-.24-.12-1.47-.72-1.7-.8-.23-.08-.4-.12-.56.12-.16.24-.64.8-.78.97-.14.16-.29.18-.53.06-.24-.12-1.02-.38-1.94-1.2-.72-.64-1.2-1.43-1.35-1.67-.14-.24-.02-.37.1-.49.11-.11.24-.29.36-.43.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.56-1.36-.78-1.86-.2-.5-.42-.42-.56-.43-.14 0-.3-.02-.46-.02Z" />
    </svg>
  );
}

// ─── ICONO WALKIE TALKIE (SVG inline) ───────────────────────────────────────
function WalkieTalkieIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M8 6V2" />
      <rect x="5" y="6" width="14" height="16" rx="3" />
      <path d="M9 11h6" />
      <path d="M9 14h6" />
      <circle cx="12" cy="18" r="1" />
    </svg>
  );
}

// ─── FILA DATO (icono coloreado + label + valor/edición) ───────────────────
// `wrap`: el valor puede ocupar varias líneas (notas largas) en vez de
// cortarse con "…".
function InfoRow({
  icon,
  iconBg,
  iconColor,
  label,
  value,
  editing,
  editField,
  extra,
  stackOnMobile = false,
  wrap = false,
}: {
  icon: React.ReactNode;
  iconBg: string;
  iconColor: string;
  label: string;
  value: string | null;
  editing?: boolean;
  editField?: React.ReactNode;
  extra?: React.ReactNode;
  stackOnMobile?: boolean;
  wrap?: boolean;
}) {
  const valueClass = wrap
    ? "text-sm font-medium block whitespace-pre-wrap break-words"
    : "text-sm font-medium truncate";

  return (
    <div
      className={`flex ${
        wrap ? "items-start" : "items-start sm:items-center"
      } gap-2.5 sm:gap-3 px-3 sm:px-5 py-3 sm:py-3.5 border-b border-base-content/8 last:border-none`}
    >
      <div
        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${iconBg} ${iconColor}`}
      >
        {icon}
      </div>

      {stackOnMobile ? (
        <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2">
          <div className="flex items-center gap-2 min-w-0 sm:flex-1">
            <span className="text-[10px] sm:text-[11px] font-bold opacity-40 uppercase tracking-[0.08em] w-24 sm:w-28 shrink-0">
              {label}
            </span>
            <div className="min-w-0 flex-1">
              {editing && editField ? (
                editField
              ) : (
                <span className="text-sm font-semibold truncate block">
                  {value || "—"}
                </span>
              )}
            </div>
          </div>
          {!editing && extra && (
            <div className="pl-24 sm:pl-0 shrink-0">{extra}</div>
          )}
        </div>
      ) : (
        <>
          <span
            className={`text-[10px] sm:text-[11px] font-bold opacity-40 uppercase tracking-[0.08em] w-24 sm:w-28 shrink-0 ${
              wrap ? "pt-2.5" : ""
            }`}
          >
            {label}
          </span>
          <div
            className={`flex-1 min-w-0 flex gap-2 ${
              wrap ? "items-start pt-2" : "items-center"
            }`}
          >
            {editing && editField ? (
              editField
            ) : (
              <span className={valueClass}>{value || "—"}</span>
            )}
            {!editing && extra}
          </div>
        </>
      )}
    </div>
  );
}

// Campo de texto de varias líneas para las filas largas (itinerarios, punto de
// encuentro de Bruselas, horas de llegada…).
function AreaField({
  value,
  onChange,
  rows = 3,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  placeholder?: string;
}) {
  return (
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      rows={rows}
      placeholder={placeholder}
      className="textarea textarea-bordered textarea-sm flex-1 w-full min-w-0 rounded-xl bg-base-100 leading-snug"
    />
  );
}

// Buscador de guías con radios. Independiente de la disponibilidad del día.
// La lista se pinta en un portal con position: fixed, anclada al campo pero
// con su propio ancho (hasta 360 px): así se lee el nombre completo aunque el
// campo sea estrecho (móvil) y la lista no alarga a su padre ni la recorta
// ningún contenedor con overflow. Si abajo no cabe, se abre hacia arriba.
function RadioGuidePicker({
  candidates,
  stock,
  onPick,
}: {
  candidates: GuideRef[];
  stock: Record<string, number>;
  onPick: (guide: GuideRef) => void;
}) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{
    left: number;
    width: number;
    maxHeight: number;
    top?: number;
    bottom?: number;
  } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const norm = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();

  const filtered = candidates.filter((g) => norm(g.name).includes(norm(q)));

  const place = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.visualViewport?.height ?? window.innerHeight;
    const margin = 8;
    const width = Math.min(360, vw - margin * 2);
    const left = Math.max(margin, Math.min(r.left, vw - width - margin));
    const below = vh - r.bottom - margin;
    const above = r.top - margin;
    const openUp = below < 200 && above > below;

    setPos(
      openUp
        ? {
            left,
            width,
            bottom: window.innerHeight - r.top + 4,
            maxHeight: Math.max(120, Math.min(300, above - 4)),
          }
        : {
            left,
            width,
            top: r.bottom + 4,
            maxHeight: Math.max(120, Math.min(300, below - 4)),
          },
    );
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    window.visualViewport?.addEventListener("resize", place);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      window.visualViewport?.removeEventListener("resize", place);
    };
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      const t = e.target as Node;
      if (inputRef.current?.contains(t) || panelRef.current?.contains(t))
        return;
      setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("touchstart", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("touchstart", close);
    };
  }, [open]);

  return (
    <>
      <input
        ref={inputRef}
        type="text"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder="Buscar guía con radios"
        className="input input-bordered input-sm w-full min-h-10 rounded-xl bg-base-100"
      />

      {open &&
        pos &&
        createPortal(
          <div
            ref={panelRef}
            style={{
              position: "fixed",
              left: pos.left,
              width: pos.width,
              top: pos.top,
              bottom: pos.bottom,
              maxHeight: pos.maxHeight,
            }}
            className="z-[10000] overflow-y-auto overscroll-contain rounded-xl border border-base-content/15 bg-base-100 shadow-xl"
          >
            {filtered.length === 0 ? (
              <div className="px-3 py-2.5 text-xs text-base-content/50">
                Ningún guía con radios coincide.
              </div>
            ) : (
              filtered.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    onPick(g);
                    setQ("");
                    setOpen(false);
                  }}
                  className="flex w-full items-start justify-between gap-3 px-3 py-2.5 text-left text-sm font-semibold hover:bg-base-200/60 active:bg-base-200 border-b border-base-content/5 last:border-none"
                >
                  <span className="min-w-0 break-words">{g.name}</span>
                  <span className="shrink-0 pt-0.5 text-[10px] font-bold uppercase text-base-content/40">
                    tiene {stock[g.id] ?? 0}
                  </span>
                </button>
              ))
            )}
          </div>,
          document.body,
        )}
    </>
  );
}

// ─── NOTAS / OBSERVACIONES LARGAS ───────────────────────────────────────────
// **texto** se muestra en negrita (sin los asteriscos). Solo crea elementos de
// React, nunca HTML, así que no hay riesgo de inyección.
function renderNotesText(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.length > 4 && part.startsWith("**") && part.endsWith("**") ? (
      <strong key={i} className="font-bold">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <span key={i}>{part}</span>
    ),
  );
}

const NOTES_MAX_LINES = 8;

function NotesModal({
  title,
  text,
  onClose,
}: {
  title: string;
  text: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Por encima de EventPage (z-[999] en móvil).
  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-stretch justify-center md:items-center md:p-6">
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative flex h-full w-full flex-col bg-base-100 [html[data-theme='light']_&]:bg-white md:h-auto md:max-h-[85vh] md:max-w-2xl md:rounded-3xl md:shadow-2xl"
      >
        <div className="flex shrink-0 items-center gap-3 border-b border-base-content/10 px-4 py-3.5 md:px-6 md:py-4">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-orange-100 text-orange-600">
            <StickyNote size={16} />
          </div>
          <h2 className="flex-1 min-w-0 truncate text-base font-black tracking-tight">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="btn btn-ghost btn-circle btn-sm"
          >
            <X size={20} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:px-6 md:pb-6">
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
            {renderNotesText(text)}
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
}

// Fila de notas: muestra como máximo NOTES_MAX_LINES líneas y, si el texto es
// más largo, un icono abajo a la derecha abre el texto completo en un modal.
// En modo edición se comporta como cualquier otra fila (InfoRow).
function NotesRow({
  icon,
  iconBg,
  iconColor,
  label,
  value,
  hasValue,
  editing,
  editField,
}: {
  icon: React.ReactNode;
  iconBg: string;
  iconColor: string;
  label: string;
  value: string;
  hasValue: boolean; // false = es el texto "sin notas", sin recorte ni modal
  editing?: boolean;
  editField?: React.ReactNode;
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [overflow, setOverflow] = useState(false);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setOverflow(el.scrollHeight > el.clientHeight + 1);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [value, editing]);

  if (editing && editField) {
    return (
      <InfoRow
        icon={icon}
        iconBg={iconBg}
        iconColor={iconColor}
        label={label}
        value={value}
        wrap
        editing
        editField={editField}
      />
    );
  }

  return (
    <>
      <div className="flex items-start gap-2.5 sm:gap-3 px-3 sm:px-5 py-3 sm:py-3.5 border-b border-base-content/8 last:border-none">
        <div
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${iconBg} ${iconColor}`}
        >
          {icon}
        </div>

        <span className="text-[10px] sm:text-[11px] font-bold opacity-40 uppercase tracking-[0.08em] w-24 sm:w-28 shrink-0 pt-2.5">
          {label}
        </span>

        <div className="flex-1 min-w-0 pt-2">
          <p
            ref={ref}
            className="text-sm font-medium whitespace-pre-wrap break-words"
            style={
              hasValue
                ? {
                    display: "-webkit-box",
                    WebkitLineClamp: NOTES_MAX_LINES,
                    WebkitBoxOrient: "vertical",
                    overflow: "hidden",
                  }
                : undefined
            }
          >
            {hasValue ? renderNotesText(value) : value}
          </p>

          {overflow && (
            <div className="mt-1.5 flex justify-end">
              <button
                type="button"
                onClick={() => setOpen(true)}
                aria-label="Ver notas completas"
                title="Ver notas completas"
                className="w-8 h-8 rounded-full bg-orange-50 text-orange-600 border border-orange-100 flex items-center justify-center hover:bg-orange-100 active:scale-95 transition"
              >
                <Maximize2 size={14} />
              </button>
            </div>
          )}
        </div>
      </div>

      {open && (
        <NotesModal title={label} text={value} onClose={() => setOpen(false)} />
      )}
    </>
  );
}

// ─── FILA DE RADIOS ─────────────────────────────────────────────────────────
// Lectura:  "Radios: 40" y debajo una línea por persona ("Ana - 20 radios").
// Edición:  [cantidad] [buscador de guía] [X] por fila + "Añadir guía".
// `stock` (radios que tiene cada guía) es solo una referencia para que la
// coordinadora calcule: NO limita la cantidad que ella decide tomar.
function RadiosRow({
  radios,
  onChange,
  editing,
  guides,
  stock,
}: {
  radios: RadioDraft[];
  onChange: (next: RadioDraft[]) => void;
  editing: boolean;
  guides: GuideRef[];
  stock: Record<string, number>;
}) {
  const used = new Set(radios.map((r) => r.guideId).filter(Boolean));
  const candidates = guides.filter(
    (g) => (stock[g.id] ?? 0) > 0 && !used.has(g.id),
  );
  const total = radios.reduce((s, r) => s + (r.guideId ? r.quantity : 0), 0);

  const patch = (key: string, p: Partial<RadioDraft>) =>
    onChange(radios.map((r) => (r.key === key ? { ...r, ...p } : r)));

  const canAdd =
    candidates.length > 0 && radios.every((r) => r.guideId !== null);

  return (
    <div className="flex items-start gap-2.5 sm:gap-3 px-3 sm:px-5 py-3 sm:py-3.5 border-b border-base-content/8 last:border-none">
      <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-amber-100 text-amber-600">
        <WalkieTalkieIcon size={16} />
      </div>

      <span className="text-[10px] sm:text-[11px] font-bold opacity-40 uppercase tracking-[0.08em] w-24 sm:w-28 shrink-0 pt-2.5">
        Radios
      </span>

      <div className="flex-1 min-w-0 flex flex-col gap-2 pt-1.5">
        {!editing ? (
          total === 0 ? (
            <span className="text-sm font-medium">—</span>
          ) : (
            <>
              <span className="text-sm font-bold">{total}</span>
              <div className="flex flex-col gap-1">
                {radios
                  .filter((r) => r.guideId)
                  .map((r) => (
                    <span key={r.key} className="text-sm font-medium">
                      {r.guideName}
                      <span className="opacity-40"> - </span>
                      <span className="font-bold">
                        {r.quantity} {r.quantity === 1 ? "radio" : "radios"}
                      </span>
                    </span>
                  ))}
              </div>
            </>
          )
        ) : (
          <>
            {radios.map((r) => {
              const has = r.guideId ? (stock[r.guideId] ?? 0) : 0;
              const exceeds = !!r.guideId && r.quantity > has;
              return (
                <div key={r.key} className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={r.quantity}
                    onChange={(e) =>
                      patch(r.key, {
                        quantity: Math.min(
                          99,
                          Math.max(1, Math.round(Number(e.target.value) || 1)),
                        ),
                      })
                    }
                    aria-label="Cantidad de radios"
                    className="input input-bordered input-sm order-1 w-20 min-h-10 rounded-xl bg-base-100 shrink-0"
                  />

                  {/* Móvil: el guía va en su propia línea (ancho completo) y la
                      X queda arriba a la derecha. Desde sm: todo en una fila. */}
                  <div className="order-3 basis-full min-w-0 sm:order-2 sm:basis-0 sm:flex-1">
                    {r.guideId ? (
                      <div className="flex min-h-10 min-w-0 items-center justify-between gap-2 rounded-xl border border-base-content/10 bg-base-200/50 px-3 py-1.5">
                        <span className="min-w-0 break-words text-sm font-semibold">
                          {r.guideName}
                        </span>
                        <span
                          className={`shrink-0 text-[10px] font-bold uppercase ${
                            exceeds ? "text-amber-600" : "text-base-content/40"
                          }`}
                          title={
                            exceeds
                              ? "Pides más radios de las que tiene registradas"
                              : undefined
                          }
                        >
                          tiene {has}
                        </span>
                      </div>
                    ) : (
                      <RadioGuidePicker
                        candidates={candidates}
                        stock={stock}
                        onPick={(g) =>
                          patch(r.key, { guideId: g.id, guideName: g.name })
                        }
                      />
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onChange(radios.filter((x) => x.key !== r.key))
                    }
                    aria-label="Quitar guía de radios"
                    className="btn btn-sm btn-square btn-ghost rounded-xl border border-base-content/15 shrink-0 order-2 ml-auto sm:order-3 sm:ml-0"
                  >
                    <X size={16} />
                  </button>
                </div>
              );
            })}

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={!canAdd}
                onClick={() =>
                  onChange([
                    ...radios,
                    {
                      key: crypto.randomUUID(),
                      guideId: null,
                      guideName: "",
                      quantity: 1,
                    },
                  ])
                }
                className="btn btn-sm btn-outline rounded-xl gap-1.5 disabled:opacity-40"
              >
                <Plus size={14} />
                Añadir guía
              </button>

              {total > 0 && (
                <span className="text-xs font-bold text-base-content/50">
                  Total: {total}
                </span>
              )}
            </div>

            {candidates.length === 0 && radios.every((r) => r.guideId) && (
              <span className="text-[11px] text-base-content/40">
                No quedan guías con radios disponibles.
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ─── BRIEFING (archivos con las instrucciones del día) ──────────────────────
// Aparece en TODOS los tours. La coordinadora puede subir uno o varios archivos
// (PDF, Word o foto/captura: p. ej. "10:00-12:00 tour por Bruselas, 13:45 tren
// a Gante…") y el guía los abre o los descarga. Todavía NO está conectado al Sheet.
//  · Archivos: bucket privado `tour-briefings` (ruta `<tour_id>/<archivo>`).
//  · Referencia: tabla `tour_briefings` (UNA FILA POR ARCHIVO, clave `id`).
// Los enlaces son firmados y caducan a la hora; se vuelven a pedir al abrir el tour.
// Ver briefing.sql y briefing-multi.sql para la tabla, el bucket y las políticas.
const BRIEFING_BUCKET = "tour-briefings";
const BRIEFING_MAX_BYTES = 10 * 1024 * 1024;
const BRIEFING_MIME: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  // Fotos y capturas (el iPhone convierte las HEIC a JPG al elegirlas).
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};
// Para el selector de archivos: sale de BRIEFING_MIME, así nunca se desajusta.
const BRIEFING_ACCEPT = [
  ...Object.keys(BRIEFING_MIME).map((ext) => `.${ext}`),
  ...new Set(Object.values(BRIEFING_MIME)),
].join(",");

interface BriefingFile {
  id: string;
  path: string;
  name: string;
  uploadedAt: string | null;
  viewUrl: string | null;
  downloadUrl: string | null;
}

const errText = (err: unknown, fallback: string): string =>
  (err as { message?: string } | null)?.message || fallback;

function BriefingRow({
  tourId,
  isAdmin,
}: {
  tourId: string;
  isAdmin: boolean;
}) {
  const db = supabase as unknown as SupabaseClient;
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<BriefingFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  const load = useCallback(async () => {
    try {
      const { data, error: e } = await db
        .from("tour_briefings")
        .select("id, path, file_name, uploaded_at")
        .eq("tour_id", tourId)
        .order("uploaded_at", { ascending: true });
      if (e) throw e;

      const rows = (data ?? []) as {
        id: string;
        path: string;
        file_name: string;
        uploaded_at: string | null;
      }[];
      const store = db.storage.from(BRIEFING_BUCKET);

      const list: BriefingFile[] = await Promise.all(
        rows.map(async (row) => {
          const [view, dl] = await Promise.all([
            store.createSignedUrl(row.path, 3600),
            store.createSignedUrl(row.path, 3600, {
              download: row.file_name,
            }),
          ]);
          return {
            id: row.id,
            path: row.path,
            name: row.file_name,
            uploadedAt: row.uploaded_at,
            viewUrl: view.data?.signedUrl ?? null,
            downloadUrl: dl.data?.signedUrl ?? null,
          };
        }),
      );

      setFiles(list);
    } catch (err) {
      console.error("Error cargando los archivos del briefing:", err);
      setFiles([]);
      setErrors(["No se pudieron cargar los archivos."]);
    } finally {
      setLoading(false);
    }
  }, [db, tourId]);

  // Al abrir otro tour se vacía lo anterior y se vuelve a cargar.
  useEffect(() => {
    setErrors([]);
    setFiles([]);
    setLoading(true);
    load();
  }, [load]);

  async function handlePick(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = ""; // permite volver a elegir el mismo archivo
    if (picked.length === 0) return;

    setBusy(true);
    setErrors([]);

    const store = db.storage.from(BRIEFING_BUCKET);
    const failed: string[] = [];

    // Uno a uno: si un archivo falla, los demás se suben igualmente.
    for (let i = 0; i < picked.length; i++) {
      const file = picked[i];
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "";

      if (!(ext in BRIEFING_MIME)) {
        failed.push(`${file.name}: formato no admitido (PDF, Word o foto).`);
        continue;
      }
      if (file.size > BRIEFING_MAX_BYTES) {
        failed.push(`${file.name}: pesa más de 10 MB.`);
        continue;
      }

      const safe = file.name
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-zA-Z0-9._-]+/g, "_")
        .slice(-80);
      const path = `${tourId}/${Date.now()}-${i}-${safe}`;

      try {
        const { error: upErr } = await store.upload(path, file, {
          contentType: BRIEFING_MIME[ext],
          upsert: false,
        });
        if (upErr) throw upErr;

        const { error: rowErr } = await db.from("tour_briefings").insert({
          tour_id: tourId,
          path,
          file_name: file.name,
          uploaded_at: new Date().toISOString(),
        });
        if (rowErr) {
          await store.remove([path]); // no dejar el archivo huérfano
          throw rowErr;
        }
      } catch (err) {
        failed.push(`${file.name}: ${errText(err, "no se pudo subir.")}`);
      }
    }

    setErrors(failed);
    await load();
    setBusy(false);
  }

  async function handleRemove(file: BriefingFile) {
    if (!window.confirm(`¿Quitar "${file.name}" de este tour?`)) return;

    setBusy(true);
    setErrors([]);
    try {
      const { error: delErr } = await db
        .from("tour_briefings")
        .delete()
        .eq("id", file.id);
      if (delErr) throw delErr;

      await db.storage.from(BRIEFING_BUCKET).remove([file.path]);
      setFiles((prev) => prev.filter((f) => f.id !== file.id));
    } catch (err) {
      setErrors([errText(err, "No se pudo quitar el archivo.")]);
    } finally {
      setBusy(false);
    }
  }

  const btn = "btn btn-sm btn-outline rounded-xl gap-1.5";

  return (
    <div className="flex items-start gap-2.5 sm:gap-3 px-3 sm:px-5 py-3 sm:py-3.5 border-b border-base-content/8 last:border-none">
      <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-violet-100 text-violet-600">
        <FileText size={16} />
      </div>

      <span className="text-[10px] sm:text-[11px] font-bold opacity-40 uppercase tracking-[0.08em] w-24 sm:w-28 shrink-0 pt-2.5">
        Briefing
      </span>

      <div className="flex-1 min-w-0 flex flex-col gap-2 pt-1.5">
        {loading ? (
          <span className="loading loading-spinner loading-sm" />
        ) : (
          <>
            {files.length === 0 && !isAdmin && (
              <span className="text-sm font-medium opacity-60">
                Sin archivos todavía
              </span>
            )}

            {files.map((file) => (
              <div
                key={file.id}
                className="flex flex-col gap-2 rounded-xl border border-base-content/10 bg-base-200/40 p-2.5"
              >
                <div className="min-w-0">
                  <span className="block break-words text-sm font-semibold">
                    {file.name}
                  </span>
                  {file.uploadedAt && (
                    <span className="block text-[11px] opacity-45">
                      Subido el{" "}
                      {new Date(file.uploadedAt).toLocaleDateString("es-ES", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {file.viewUrl && (
                    <a
                      href={file.viewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={btn}
                    >
                      <ExternalLink size={14} />
                      Abrir
                    </a>
                  )}
                  {file.downloadUrl && (
                    <a href={file.downloadUrl} className={btn}>
                      <Download size={14} />
                      Descargar
                    </a>
                  )}
                  {isAdmin && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRemove(file)}
                      aria-label={`Quitar ${file.name}`}
                      className="btn btn-sm btn-square btn-ghost rounded-xl border border-base-content/15 text-error disabled:opacity-40"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              </div>
            ))}

            {isAdmin && (
              <div className="flex flex-col items-start gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => inputRef.current?.click()}
                  className={`${btn} disabled:opacity-40`}
                >
                  {busy ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Plus size={14} />
                  )}
                  Añadir archivo
                </button>
                <span className="text-[11px] opacity-45">
                  PDF, Word o foto, hasta 10 MB cada uno.
                </span>
              </div>
            )}
          </>
        )}

        {errors.length > 0 && (
          <div className="flex flex-col gap-0.5">
            {errors.map((msg, i) => (
              <span
                key={i}
                className="text-xs font-semibold text-error break-words"
              >
                {msg}
              </span>
            ))}
          </div>
        )}

        {isAdmin && (
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={BRIEFING_ACCEPT}
            onChange={handlePick}
            className="hidden"
          />
        )}
      </div>
    </div>
  );
}

// ─── INSIGNIA DE ESTADO DE CONFIRMACIÓN ─────────────────────────────────────
function StatusBadge({ status }: { status: AssignmentStatus }) {
  const { t } = useTranslation("eventBody");
  const map = {
    pending: ["badge-warning", "pending"],
    accepted: ["badge-success", "accepted"],
    rejected: ["badge-error", "rejected"],
    cancelled: ["badge-ghost", "cancelled"],
  } as const;
  const [cls, key] = map[status];
  return (
    <span className={`badge badge-sm ${cls} shrink-0`}>
      {t(`status.${key}`)}
    </span>
  );
}

// ─── FILA DE GUÍA (titular / back-up) ───────────────────────────────────────
// Con guía: tarjeta con foto (o inicial), nombre, WhatsApp, estado, acciones y,
// DENTRO de la misma tarjeta, su facturación (`billingPanel`: la admin lo ve en
// todas las filas; un guía, solo en la suya y en solo lectura).
// Sin guía: si es el siguiente puesto libre y quien mira puede gestionar,
// botón "+ Añadir …" con aura que abre GuidePickerModal.
//
// Confirmación: si el guía asignado es quien está viendo la pantalla (`isMine`)
// y su asignación está pendiente, ve Aceptar / Rechazar en vez de la X.
// `canManage`: solo la coordinadora y solo si el tour NO está finalizado.
// `inviteSent`: viene de tour_assignments.invite_sent_at (base de datos).
// Móvil: los botones van en fila propia, a todo el ancho; en escritorio (sm+)
// van a la derecha, compactos.
function GuideSlotRow({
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
  billingPanel?: React.ReactNode;
}) {
  const { t } = useTranslation("eventBody");
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState(false);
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

  const handleRemove = () => run(() => onUnassign());
  const handleRespond = (accept: boolean) =>
    assignment ? run(() => onRespond(assignment.id, accept)) : undefined;
  const handleAdminConfirm = () =>
    assignment ? run(() => onAdminConfirm(assignment.id)) : undefined;

  const canRespond = isMine && assignment?.status === "pending";
  const showAdminConfirm =
    canManage && canAdminConfirm && !isMine && assignment?.status === "pending";
  const showInvite = canManage && assignment?.status === "pending";
  const guideWhatsapp = phoneToWhatsappDigits(current?.phone);
  const hasActions = canRespond || canManage;

  const actionBtn =
    "btn btn-md sm:btn-xs h-auto min-h-12 sm:min-h-6 py-2 sm:py-0.5 flex-1 sm:flex-none rounded-xl sm:rounded-lg gap-1.5 text-center leading-tight whitespace-normal sm:whitespace-nowrap font-semibold shadow-sm sm:shadow-none active:scale-[0.97] transition-transform";

  // ── Puesto libre ────────────────────────────────────────────────────────
  if (!current) {
    const rejected = assignment?.status === "rejected";
    if (!rejected && !(canManage && showAdd)) return null;

    return (
      <div className="flex flex-col gap-2">
        {rejected && (
          <span className="px-1 text-[11px] font-semibold text-error">
            {t("guideRow.rejectedBy", {
              name: rejectedName ?? t("guideRow.aGuide"),
            })}
          </span>
        )}

        {canManage && showAdd && (
          <div className="relative group">
            {/* Aura */}
            <div
              aria-hidden
              className="absolute -inset-[3px] rounded-[1.25rem] opacity-60 blur-[9px] transition-all duration-300 group-hover:opacity-100 group-hover:-inset-[4px]"
              style={{
                background:
                  "linear-gradient(100deg,#7DD3FC 0%,#93C5FD 28%,#C4B5FD 58%,#F0ABFC 82%,#F9A8D4 100%)",
              }}
            />
            <button
              onClick={() => setPicking(true)}
              disabled={saving}
              className="cursor-pointer disabled:cursor-not-allowed relative w-full min-h-[64px] flex items-center gap-3 rounded-2xl bg-white text-slate-800 shadow-sm ring-1 ring-black/5 px-4 py-3 text-left active:scale-[0.99] transition"
            >
              <span className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 bg-slate-100 text-slate-600">
                <Plus size={19} strokeWidth={2.4} />
              </span>
              <span className="text-[15px] font-bold flex-1">{addLabel}</span>
            </button>
          </div>
        )}

        {picking && (
          <GuidePickerModal
            title={addLabel}
            guides={guides}
            tourLanguage={tourLanguage}
            loading={loading}
            onClose={() => setPicking(false)}
            onPick={(id) => {
              setPicking(false);
              void run(() => onAssign(id));
            }}
          />
        )}
      </div>
    );
  }

  // ── Puesto con guía ─────────────────────────────────────────────────────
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
                <WhatsappIcon />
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
                  className={`${actionBtn} btn-outline btn-success pointer-events-none`}
                >
                  <Check size={16} className="sm:hidden" />
                  <Check size={12} className="hidden sm:block" />
                  {t("guideRow.emailSent", { defaultValue: "Email enviado" })}
                </span>
              ) : (
                <button
                  onClick={() => run(() => onSendInvite(assignment.id))}
                  disabled={saving}
                  className={`${actionBtn} btn-outline`}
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
                  className={`${actionBtn} btn-success`}
                >
                  {t("guideRow.accept")}
                </button>
                <button
                  onClick={() => handleRespond(false)}
                  disabled={saving}
                  className={`${actionBtn} btn-outline btn-error`}
                >
                  {t("guideRow.reject")}
                </button>
              </>
            )}

            {!canRespond && showAdminConfirm && (
              <button
                onClick={handleAdminConfirm}
                disabled={saving}
                className={`${actionBtn} btn-success`}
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

// ─── REJILLA DE FOTOS (miniaturas que abren la imagen completa) ─────────────
function PhotoGrid({ urls }: { urls: string[] }) {
  const { t } = useTranslation("eventBody");

  if (urls.length === 0) {
    return (
      <span className="text-xs font-semibold text-warning">
        {t("photos.none")}
      </span>
    );
  }

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
      {urls.map((url) => (
        <a
          key={url}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="block aspect-[4/3] overflow-hidden rounded-xl border border-base-content/10 bg-base-200"
        >
          {/\.pdf($|\?)/i.test(url) ? (
            <div className="w-full h-full flex items-center justify-center text-xs font-semibold opacity-60">
              PDF
            </div>
          ) : (
            <img
              src={url}
              alt=""
              loading="lazy"
              className="w-full h-full object-cover hover:scale-[1.03] transition-transform"
            />
          )}
        </a>
      ))}
    </div>
  );
}

// ─── REVISIÓN DE FOTOS (SOLO ADMIN, SOLO TOUR FINALIZADO) ───────────────────
function PhotoReview({
  attachments,
  tourGuides,
  requires,
}: {
  attachments: TourAttachmentsData;
  tourGuides: TourGuide[];
  requires: AttachmentRequirements;
}) {
  const { t, i18n } = useTranslation("eventBody");

  // Se enseña lo que el tour exige y, además, lo que ya tenga archivos (por si
  // se subió antes de que cambiara la regla). Si no, no hay nada que revisar.
  const showPax =
    requires.pax ||
    Object.values(attachments.pax).some((urls) => urls.length > 0);
  const showVoucher =
    requires.voucher ||
    Object.values(attachments.voucher).some((urls) => urls.length > 0);

  if (!showPax && !showVoucher) return null;

  const rows: { id: string; name: string; role: string }[] = [
    ...tourGuides.map((g) => ({
      id: g.id,
      name: g.name,
      role: t(`roles.${g.slot}`),
    })),
    // Guías que subieron fotos pero ya no están asignados al tour.
    ...Object.keys({ ...attachments.pax, ...attachments.voucher })
      .filter((id) => !tourGuides.some((g) => g.id === id))
      .map((id) => ({ id, name: t("photoReview.formerGuide"), role: "" })),
  ];

  const completedLabel = attachments.completedAt
    ? new Date(attachments.completedAt).toLocaleString(i18n.language, {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  return (
    <section className="min-w-0 overflow-hidden rounded-none lg:rounded-2xl border-y lg:border border-base-content/10 bg-base-100 [html[data-theme='light']_&]:bg-white shadow-none lg:shadow-sm">
      <div className="flex items-center gap-3 px-3 sm:px-5 py-4 border-b border-base-content/8">
        <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-amber-50 text-amber-600">
          <Camera size={16} />
        </div>
        <div className="flex-1 min-w-0">
          <span className="text-xs font-extrabold uppercase tracking-[0.1em] block">
            {t("photoReview.title")}
          </span>
          <span className="text-[11px] opacity-40 block mt-0.5">
            {completedLabel
              ? t("photoReview.finishedOn", { date: completedLabel })
              : ""}
          </span>
        </div>
      </div>

      {rows.length === 0 && (
        <div className="px-3 sm:px-5 py-6 text-sm opacity-40">
          {t("photoReview.noGuidesNoPhotos")}
        </div>
      )}

      <div className="flex flex-col">
        {rows.map((row) => (
          <div
            key={row.id}
            className="px-3 sm:px-5 py-4 border-b border-base-content/8 last:border-none"
          >
            <div className="flex items-center gap-2 mb-3">
              <span className="text-sm font-bold">{row.name}</span>
              {row.role && (
                <span className="badge badge-ghost badge-sm">{row.role}</span>
              )}
            </div>

            <div
              className={`grid grid-cols-1 gap-4 ${
                showPax && showVoucher ? "md:grid-cols-2" : ""
              }`}
            >
              {showPax && (
                <div className="flex flex-col gap-2">
                  <span className="text-[10px] font-bold opacity-40 uppercase tracking-[0.08em]">
                    {t("photoReview.paxPhoto")}
                  </span>
                  <PhotoGrid urls={attachments.pax[row.id] ?? []} />
                </div>
              )}
              {showVoucher && (
                <div className="flex flex-col gap-2">
                  <span className="text-[10px] font-bold opacity-40 uppercase tracking-[0.08em]">
                    {t("photoReview.voucher")}
                  </span>
                  <PhotoGrid urls={attachments.voucher[row.id] ?? []} />
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

// ─── COMENTARIO INTERNO (privado: su autor + la admin) ─────────────────────
// Cada guía escribe SOLO el suyo; nadie puede escribir por otro, ni la admin.
// La admin ve el de todos los guías; un guía solo ve el suyo (lo garantiza la
// BD, no este componente).
function TourCommentsBlock({
  tourId,
  isAdmin,
  guideId,
  canWrite,
}: {
  tourId: string;
  isAdmin: boolean;
  guideId: string | null;
  canWrite: boolean;
}) {
  const [items, setItems] = useState<TourGuideComment[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await fetchTourComments(tourId));
    } catch (err) {
      console.error("Error cargando comentarios internos:", err);
      setItems([]);
    }
  }, [tourId]);

  useEffect(() => {
    void load();
  }, [load]);

  const mine = guideId
    ? (items?.find((i) => i.guideId === guideId) ?? null)
    : null;
  const others = (items ?? []).filter((i) => i.guideId !== guideId);

  const fmt = (iso: string) =>
    new Date(iso).toLocaleString("es-ES", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });

  async function persist(text: string) {
    setSaving(true);
    setError(null);
    try {
      await saveTourComment(tourId, text);
      await load();
      setEditing(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo guardar el comentario",
      );
    } finally {
      setSaving(false);
    }
  }

  const btn =
    "btn btn-md sm:btn-sm rounded-xl gap-1.5 font-semibold active:scale-[0.97] transition-transform";

  return (
    <section className="min-w-0 overflow-hidden rounded-none lg:rounded-2xl border-y lg:border border-base-content/10 bg-base-100 [html[data-theme='light']_&]:bg-white shadow-none lg:shadow-sm">
      <div className="flex items-center gap-3 px-3 sm:px-5 py-4 border-b border-base-content/8">
        <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-violet-50 text-violet-600">
          <MessageSquareText size={16} />
        </div>
        <div className="flex-1 min-w-0">
          <span className="text-xs font-extrabold uppercase tracking-[0.1em] block">
            Comentario interno
          </span>
          <span className="text-[11px] opacity-40 mt-0.5 flex items-center gap-1">
            <Lock size={10} />
            Privado
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-3 px-3 sm:px-5 py-4">
        {items === null ? (
          <div className="flex items-center gap-2 text-sm opacity-40">
            <Loader2 size={14} className="animate-spin" />
            Cargando...
          </div>
        ) : (
          <>
            {/* ── Mi comentario (solo quien está asignado al tour) ── */}
            {canWrite &&
              (editing ? (
                <div className="flex flex-col gap-2">
                  <textarea
                    autoFocus
                    rows={4}
                    maxLength={2000}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Escribe aquí tu comentario sobre este tour..."
                    className="textarea textarea-bordered w-full rounded-xl bg-base-100 text-sm"
                  />
                  {error && <p className="text-xs text-error">{error}</p>}
                  <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
                    {mine && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void persist("")}
                        className={`${btn} btn-ghost text-error sm:mr-auto`}
                      >
                        Eliminar
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => {
                        setEditing(false);
                        setError(null);
                      }}
                      className={`${btn} btn-outline`}
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={saving || draft.trim() === ""}
                      onClick={() => void persist(draft)}
                      className={`${btn} btn-primary`}
                    >
                      {saving && <Loader2 size={14} className="animate-spin" />}
                      Guardar
                    </button>
                  </div>
                </div>
              ) : mine ? (
                <div className="rounded-2xl border border-violet-100 bg-violet-50/60 p-3 sm:p-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="flex-1 min-w-0 whitespace-pre-wrap break-words text-sm text-slate-700">
                      {mine.comment}
                    </p>
                    <button
                      type="button"
                      aria-label="Editar comentario"
                      onClick={() => {
                        setDraft(mine.comment);
                        setEditing(true);
                      }}
                      className="w-9 h-9 rounded-full bg-white border border-violet-100 text-violet-600 flex items-center justify-center shrink-0 active:scale-95 transition"
                    >
                      <Pencil size={14} />
                    </button>
                  </div>
                  <span className="mt-2 block text-[10px] font-bold uppercase tracking-wide text-violet-400">
                    {fmt(mine.updatedAt)}
                  </span>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-base-content/15 p-4 text-center">
                  <p className="text-xs leading-relaxed text-base-content/50">
                    Solo será visible para ti y para la administración. Los
                    demás guías del tour no podrán verlo.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setDraft("");
                      setEditing(true);
                    }}
                    className={`${btn} btn-outline w-full sm:w-auto`}
                  >
                    <Plus size={14} />
                    Añadir comentario
                  </button>
                </div>
              ))}

            {/* ── Comentarios de los guías (solo la admin) ── */}
            {isAdmin &&
              others.map((c) => (
                <div
                  key={c.guideId}
                  className="rounded-2xl border border-base-content/10 bg-base-200/40 p-3 sm:p-4"
                >
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="text-sm font-bold truncate">
                      {c.guideName}
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wide opacity-40 shrink-0">
                      {fmt(c.updatedAt)}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap break-words text-sm text-base-content/80">
                    {c.comment}
                  </p>
                </div>
              ))}

            {isAdmin && !canWrite && others.length === 0 && (
              <p className="text-xs text-base-content/40">
                Ningún guía ha dejado comentarios en este tour. Los guías pueden
                añadir uno y solo lo verán ellos y la administración.
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
}

async function sendGuideInvite(assignmentId: string): Promise<void> {
  const { error } = await supabase.functions.invoke("send-guide-invite", {
    body: { assignmentId },
  });

  if (error) {
    let message = i18next.t("errors.sendInvite", { ns: "eventBody" });

    try {
      const body = await (error as { context?: Response }).context?.json();
      if (body?.error) message = body.error;
    } catch {
      // sin detalle adicional
    }

    throw new Error(message);
  }
}

// ─── COMPONENTE PRINCIPAL ────────────────────────────────────────────────────
export default function EventBody({
  event,
  form,
  setForm,
  editing,
  onAssignGuide,
  onUnassignGuide,
  radios,
  onRadiosChange,
}: EventBodyProps) {
  const { t } = useTranslation("eventBody");
  const [guides, setGuides] = useState<GuideFull[]>([]);
  const [providers, setProviders] = useState<NamedRef[]>([]);
  const [operators, setOperators] = useState<NamedRef[]>([]);
  const [tourLeaders, setTourLeaders] = useState<
    (NamedRef & { phone: string | null })[]
  >([]);
  const [guidesExpanded, setGuidesExpanded] = useState(true);

  // Radios que tiene registradas cada guía (guide_id -> cantidad). Solo es una
  // referencia para la coordinadora; no limita lo que asigna a cada tour.
  const [radioStock, setRadioStock] = useState<Record<string, number>>({});

  // Guías que dieron disponibilidad para este día/franja.
  const [availableGuideIds, setAvailableGuideIds] = useState<Set<string>>(
    new Set(),
  );
  const [loadingGuideAvailability, setLoadingGuideAvailability] =
    useState(true);

  // Guías ya ocupados en OTROS tours de la misma fecha y franja, separados por
  // el puesto que ocupan allí:
  //  · lead: bloquea para cualquier puesto de este tour.
  //  · back-up: solo bloquea para el puesto de lead; un back-up puede serlo en
  //    varios tours de la misma franja (p. ej. recoge los sobrantes de aforo).
  const [leadElsewhereIds, setLeadElsewhereIds] = useState<Set<string>>(
    new Set(),
  );
  const [backupElsewhereIds, setBackupElsewhereIds] = useState<Set<string>>(
    new Set(),
  );

  // Guía de la cuenta que está viendo la pantalla (null si es solo admin o no
  // está vinculada a ningún guía). Sirve para saber qué asignación es "mía".
  const [currentGuideId, setCurrentGuideId] = useState<string | null>(null);

  // ¿La cuenta actual es la coordinadora? Puede editar y confirmar a cualquier
  // guía. Empieza en false: hasta saberlo, se trata como no-admin.
  const [isAdmin, setIsAdmin] = useState(false);

  // Adjuntos del tour (fotos + completed_at) y guías asignados (para la
  // revisión de fotos de la coordinadora).
  const [attachments, setAttachments] = useState<TourAttachmentsData | null>(
    null,
  );
  const [tourGuides, setTourGuides] = useState<TourGuide[]>([]);

  const meta = event.meta ?? {};

  // Qué archivos exige este tour según su operador / proveedor (foto de grupo,
  // voucher, ambos o ninguno). null mientras se calcula.
  const { requirements } = useAttachmentRequirements(
    event.id,
    (meta.operatorId as string | undefined) ?? null,
    (meta.providerId as string | undefined) ?? null,
  );
  const needsFiles =
    !!requirements && (requirements.pax || requirements.voucher);

  const providerName = (meta.providerName as string) ?? null;
  const operatorName = (meta.operatorName as string) ?? null;
  const tourLeaderName = (meta.tourLeaderName as string) ?? null;
  // Ciudad e idioma: lectura desde el evento; en edición, desde el formulario.
  const cityValue = form.city ?? (meta.city as string | null) ?? null;
  // Visolume: idioma siempre Español y bloqueado. Se mira el proveedor que está
  // elegido ahora mismo (en edición puede cambiar antes de guardar).
  const effectiveProviderName = form.provider_id
    ? (providers.find((p) => p.id === form.provider_id)?.name ?? providerName)
    : null;
  const languageLocked = isVisolumeProvider(effectiveProviderName);
  const languageValue = languageLocked
    ? VISOLUME_LANGUAGE
    : (form.language ?? (meta.language as string | null) ?? null);

  // ── Agenda de origen ────────────────────────────────────────────────────
  // Los tours de la Agenda de Bruselas llevan sus columnas extra (siempre
  // visibles y editables), el briefing, y dos filas con el nombre de su columna.
  const isBruselas =
    String(meta.sheetSource ?? "")
      .trim()
      .toLowerCase() === "bruselas";
  const meetingLabel = isBruselas
    ? "Hora y Punto de Encuentro"
    : t("tourInfo.meetingPoint");
  const courierLabel = isBruselas
    ? "Guía Acompañante o Cliente"
    : t("tourInfo.courier");

  const phoneDisplay = formatPhoneDisplay(
    form.tour_leader_phone ?? (meta.leaderPhone as string),
  );
  const whatsappDigits = phoneToWhatsappDigits(meta.leaderPhone as string);
  const [leaderOperatorMap, setLeaderOperatorMap] = useState<
    Map<string, Set<string>>
  >(new Map());

  // Estado de confirmación de cada puesto (viene de fetchTours → adaptTours).
  const assignments =
    (meta.assignments as
      | Partial<Record<GuideSlot, SlotAssignment>>
      | undefined) ?? {};

  // ── Tour finalizado: se bloquea todo lo editable ────────────────────────
  // Se considera finalizado si tiene completed_at o si el estado ya es
  // "Finalizado" (ajusta el texto si en tu BD se guarda distinto).
  const isFinalized =
    attachments?.completedAt != null || meta.status === "Finalizado";

  // Solo la coordinadora edita, y nunca un tour finalizado.
  const canEdit = editing && isAdmin && !isFinalized;
  const canManageGuides = isAdmin && !isFinalized;

  // ── Invitaciones enviadas ───────────────────────────────────────────────
  // Fuente de verdad: tour_assignments.invite_sent_at, que send-guide-invite
  // rellena solo cuando el evento de Google y el email salieron bien.
  // Mapa: id de asignación -> fecha de envío.
  const [inviteSentAt, setInviteSentAt] = useState<Record<string, string>>({});

  // Cambia si se asigna otro guía o si una asignación cambia de estado.
  const assignmentsKey = Object.values(assignments)
    .filter((a): a is SlotAssignment => !!a)
    .map((a) => `${a.id}:${a.status}`)
    .sort()
    .join(",");

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;

    (async () => {
      const { data, error } = await supabase
        .from("tour_assignments")
        .select("id, invite_sent_at")
        .eq("tour_id", event.id)
        .not("invite_sent_at", "is", null);

      if (cancelled) return;
      if (error) {
        console.error("Error cargando invitaciones enviadas:", error);
        return;
      }

      setInviteSentAt(
        Object.fromEntries(
          (data ?? []).map((r) => [r.id, r.invite_sent_at as string]),
        ),
      );
    })();

    return () => {
      cancelled = true;
    };
  }, [event.id, isAdmin, assignmentsKey]);

  // ── Adjuntos del tour ───────────────────────────────────────────────────
  const refreshAttachments = useCallback(async () => {
    try {
      setAttachments(await fetchTourAttachments(event.id));
    } catch (err) {
      console.error("Error cargando adjuntos del tour:", err);
    }
  }, [event.id]);

  // Al cambiar de tour se vacía lo anterior.
  useEffect(() => {
    setAttachments(null);
  }, [event.id]);

  // Se vuelve a leer al abrir el tour y cada vez que cambie su estado
  // (por ejemplo cuando pasa a Finalizado y el padre recarga los tours).
  useEffect(() => {
    refreshAttachments();
  }, [refreshAttachments, meta.status]);

  // Guías asignados (nombre + puesto) solo para la revisión de la admin.
  useEffect(() => {
    if (!isAdmin || !isFinalized) return;
    let cancelled = false;

    fetchTourGuides(event.id)
      .then((rows) => {
        if (!cancelled) setTourGuides(rows);
      })
      .catch((err) => {
        console.error("Error cargando guías del tour:", err);
        if (!cancelled) setTourGuides([]);
      });

    return () => {
      cancelled = true;
    };
  }, [event.id, isAdmin, isFinalized]);

  // ── Guía de la cuenta actual ────────────────────────────────────────────
  useEffect(() => {
    fetchCurrentGuideId()
      .then(setCurrentGuideId)
      .catch(() => setCurrentGuideId(null));

    fetchIsAdmin()
      .then(setIsAdmin)
      .catch(() => setIsAdmin(false));
  }, []);

  // ── Datos de referencia (guías, proveedores, operadores, tour leaders) ──
  // SOLO para la coordinadora: contienen correos y teléfonos de guías y de
  // guías correo, y solo se usan para editar. Un guía normal no los descarga.
  useEffect(() => {
    if (!isAdmin) return;

    (async () => {
      const [
        { data: g },
        { data: p },
        { data: o },
        { data: tl },
        { data: history },
      ] = await Promise.all([
        supabase
          .from("guides")
          .select("id, name, phone, email, radio_quantity, city, languages")
          .order("name"),
        supabase.from("providers").select("id, name").order("name"),
        supabase.from("tour_operators").select("id, name").order("name"),
        supabase.from("tour_leaders").select("id, name, phone").order("name"),
        supabase
          .from("tours")
          .select("tour_leader_id, tour_operator_id")
          .not("tour_leader_id", "is", null)
          .not("tour_operator_id", "is", null),
      ]);
      if (g) {
        setGuides(g as unknown as GuideFull[]);
        setRadioStock(
          Object.fromEntries(
            (
              g as unknown as { id: string; radio_quantity: number | null }[]
            ).map((x) => [x.id, x.radio_quantity ?? 0]),
          ),
        );
      }
      if (p) setProviders(p as NamedRef[]);
      if (o) setOperators(o as NamedRef[]);
      if (tl) setTourLeaders(tl as (NamedRef & { phone: string | null })[]);

      if (history) {
        const map = new Map<string, Set<string>>();
        for (const row of history as {
          tour_leader_id: string;
          tour_operator_id: string;
        }[]) {
          const set = map.get(row.tour_leader_id) ?? new Set<string>();
          set.add(row.tour_operator_id);
          map.set(row.tour_leader_id, set);
        }
        setLeaderOperatorMap(map);
      }
    })();
  }, [isAdmin]);

  // ── Disponibilidad de guías para este día / franja ──────────────────────
  // Solo la coordinadora asigna guías, así que solo ella la necesita.
  useEffect(() => {
    if (!isAdmin) {
      setLoadingGuideAvailability(false);
      return;
    }

    let cancelled = false;

    async function loadGuideAvailability() {
      setLoadingGuideAvailability(true);

      try {
        const period = normalizePeriod(
          event.meta?.period as string | undefined,
        );

        const ids = await fetchAvailableGuideIdsForDate(event.date, period);

        if (!cancelled) {
          setAvailableGuideIds(ids);
        }
      } catch (error) {
        console.error("Error cargando disponibilidad de guías:", error);

        if (!cancelled) {
          setAvailableGuideIds(new Set());
        }
      } finally {
        if (!cancelled) {
          setLoadingGuideAvailability(false);
        }
      }
    }

    loadGuideAvailability();

    return () => {
      cancelled = true;
    };
  }, [event.date, event.meta?.period, isAdmin]);

  // ── Guías ya ocupados en otros tours de la misma fecha / franja ─────────
  useEffect(() => {
    if (!isAdmin) return;

    let cancelled = false;

    async function loadAssignedGuides() {
      const period = normalizePeriod(event.meta?.period as string | undefined);

      // Mismas franjas que chocan con la de este tour (un FULLDAY choca con
      // AM, PM y FULLDAY; AM/PM chocan también con FULLDAY).
      const { data, error } = await supabase
        .from("tours")
        .select(
          "id, period, status, guide_lead_id, backup_1_id, backup_2_id, backup_3_id",
        )
        .eq("date", event.date)
        .in("period", overlappingPeriods(period))
        .neq("id", event.id);

      if (cancelled) return;

      if (error) {
        console.error("Error obteniendo guías ya asignados:", error);
        setLeadElsewhereIds(new Set());
        setBackupElsewhereIds(new Set());
        return;
      }

      const leads = new Set<string>();
      const backups = new Set<string>();

      for (const tour of data ?? []) {
        // Los tours cancelados no consumen guías.
        if (tour.status === "Cancelado") continue;

        if (tour.guide_lead_id) leads.add(tour.guide_lead_id);
        if (tour.backup_1_id) backups.add(tour.backup_1_id);
        if (tour.backup_2_id) backups.add(tour.backup_2_id);
        if (tour.backup_3_id) backups.add(tour.backup_3_id);
      }

      setLeadElsewhereIds(leads);
      setBackupElsewhereIds(backups);
    }

    loadAssignedGuides();

    return () => {
      cancelled = true;
    };
  }, [event.date, event.id, event.meta?.period, isAdmin]);

  function handleTourLeaderChange(id: string) {
    const leader = tourLeaders.find((l) => l.id === id);
    setForm((f) => ({
      ...f,
      tour_leader_id: id || null,
      tour_leader_phone: leader?.phone ?? f.tour_leader_phone,
    }));
  }

  // ── Guías que se pueden elegir en cada slot ─────────────────────────────
  const slotGuide: Record<GuideSlot, GuideRef | null> = {
    guide_lead_id: (meta.guideLead as GuideRef | null) ?? null,
    backup_1_id: (meta.backup1 as GuideRef | null) ?? null,
    backup_2_id: (meta.backup2 as GuideRef | null) ?? null,
    backup_3_id: (meta.backup3 as GuideRef | null) ?? null,
  };

  function getGuidesForSlot(slot: GuideSlot): GuideFull[] {
    const currentId = slotGuide[slot]?.id ?? null;
    const isLeadSlot = slot === "guide_lead_id";

    const guidesAlreadyInThisTour = new Set<string>();
    for (const s of Object.keys(slotGuide) as GuideSlot[]) {
      const id = slotGuide[s]?.id;
      if (s !== slot && id) guidesAlreadyInThisTour.add(id);
    }

    return guides.filter((guide) => {
      if (!availableGuideIds.has(guide.id)) return false;
      if (guide.id === currentId) return true;
      if (guidesAlreadyInThisTour.has(guide.id)) return false;
      // Lead en otro tour de la franja: no puede ir en ningún puesto de este.
      if (leadElsewhereIds.has(guide.id)) return false;
      // Back-up en otro tour de la franja: no puede ser lead aquí, pero sí
      // back-up (un solo back-up puede cubrir los sobrantes de varios tours).
      if (isLeadSlot && backupElsewhereIds.has(guide.id)) return false;
      return true;
    });
  }

  // `event.meta` es un objeto sin tipo fijo: se castea igual que en el resto
  // del componente para poder leer `.id` sin que TypeScript proteste.
  const leadId = (meta.guideLead as GuideRef | null)?.id ?? null;
  const backup1Id = (meta.backup1 as GuideRef | null)?.id ?? null;
  const backup2Id = (meta.backup2 as GuideRef | null)?.id ?? null;
  const backup3Id = (meta.backup3 as GuideRef | null)?.id ?? null;
  const attachmentsKey = `${leadId}-${backup1Id}-${backup2Id}-${backup3Id}-${String(meta.status ?? "")}`;
  const isAssignedGuide =
    currentGuideId !== null &&
    [leadId, backup1Id, backup2Id, backup3Id].includes(currentGuideId);
  // Un tour cancelado no se factura: ni se calcula ni se queda "Calculando…".
  const isCancelled = String(meta.status ?? "").trim() === "Cancelado";
  // Fecha del formulario (si EventPage aún no la trae, se usa la del tour).
  const dateValue =
    (form as unknown as { date?: string }).date?.slice(0, 10) ??
    event.date.slice(0, 10);
  // Facturación del día: la admin la ve en todas las filas de guía; un guía
  // asignado la calcula igual (la RLS solo le devuelve sus tours) y ve solo la
  // suya, en solo lectura.
  const billingPreview = useTourBillingPreview(
    event.id,
    event.date,
    (isAdmin || isAssignedGuide) && !isCancelled,
    attachmentsKey,
  );

  return (
    <div className="w-full min-w-0 bg-base-100">
      {/* ── Aviso de tour finalizado ── */}
      {isFinalized && (
        <div className="flex items-center gap-2 px-3 sm:px-5 py-2.5 bg-base-200 border-b border-base-content/10 text-xs font-semibold">
          <Lock size={13} className="opacity-60" />
          <span className="opacity-70">{t("finalizedNotice")}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] gap-0 md:gap-3 lg:gap-4 p-0 lg:p-4">
        {/* ── Columna izquierda: datos del tour ── */}
        <section className="min-w-0 overflow-hidden rounded-none lg:rounded-2xl border-y lg:border border-base-content/10 bg-base-100 [html[data-theme='light']_&]:bg-white shadow-none lg:shadow-sm">
          <div className="px-3 sm:px-5 pt-4 pb-2">
            <h2 className="text-xs font-extrabold uppercase tracking-[0.12em] opacity-45">
              {t("tourInfo.title")}
            </h2>
          </div>

          <div className="flex flex-col">
            {/* Fecha: solo la coordinadora, mientras edita. Cambiarla mueve el tour
                de día; los guías asignados se conservan. */}
            {canEdit && (
              <InfoRow
                icon={<CalendarDays size={16} />}
                iconBg="bg-rose-100"
                iconColor="text-rose-600"
                label={t("tourInfo.date", { defaultValue: "Fecha" })}
                value={dateValue}
                editing
                editField={
                  <input
                    type="date"
                    value={dateValue}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v) setForm((f) => ({ ...f, date: v }) as typeof f);
                    }}
                    className="input input-bordered input-sm flex-1 min-w-0 max-w-[12rem] min-h-10 rounded-xl bg-base-100"
                  />
                }
              />
            )}

            <InfoRow
              icon={<Compass size={16} />}
              iconBg="bg-blue-100"
              iconColor="text-blue-600"
              label={t("tourInfo.provider")}
              value={providerName}
              editing={canEdit}
              editField={
                <select
                  value={form.provider_id ?? ""}
                  onChange={(e) => {
                    const id = e.target.value || null;
                    const name = providers.find((p) => p.id === id)?.name;
                    setForm((f) => ({
                      ...f,
                      provider_id: id,
                      // Al elegir Visolume el idioma pasa a Español.
                      ...(isVisolumeProvider(name)
                        ? { language: VISOLUME_LANGUAGE }
                        : {}),
                    }));
                  }}
                  className="select select-bordered select-sm flex-1 min-h-10 rounded-xl bg-base-100"
                >
                  <option value="">{t("unassigned")}</option>
                  {providers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              }
            />

            <InfoRow
              icon={<Building2 size={16} />}
              iconBg="bg-purple-100"
              iconColor="text-purple-600"
              label={t("tourInfo.operator")}
              value={operatorName}
              editing={canEdit}
              editField={
                <select
                  value={form.tour_operator_id ?? ""}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      tour_operator_id: e.target.value || null,
                    }))
                  }
                  className="select select-bordered select-sm flex-1 min-h-10 rounded-xl bg-base-100"
                >
                  <option value="">{t("unassigned")}</option>
                  {operators.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              }
            />

            <InfoRow
              icon={<Tag size={16} />}
              iconBg="bg-emerald-100"
              iconColor="text-emerald-600"
              label={t("tourInfo.tourType")}
              value={event.tour}
              editing={canEdit}
              editField={
                <input
                  type="text"
                  value={form.tour_type}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, tour_type: e.target.value }))
                  }
                  className="input input-bordered input-sm flex-1 min-h-10 rounded-xl bg-base-100"
                />
              }
            />

            {/* Ciudad: debajo del tipo de tour. */}
            <InfoRow
              icon={<Landmark size={16} />}
              iconBg="bg-amber-100"
              iconColor="text-amber-600"
              label={t("tourInfo.city", { defaultValue: "Ciudad" })}
              value={cityValue}
              editing={canEdit}
              editField={
                <input
                  type="text"
                  value={form.city ?? ""}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, city: e.target.value }))
                  }
                  className="input input-bordered input-sm flex-1 min-h-10 rounded-xl bg-base-100"
                />
              }
            />

            {/* Punto de encuentro. En Bruselas es "Hora y Punto de Encuentro" y
                suele ser un texto largo: se muestra entero (varias líneas) y
                se edita en un cuadro grande. */}
            <InfoRow
              icon={<MapPin size={16} />}
              iconBg="bg-pink-100"
              iconColor="text-pink-600"
              label={meetingLabel}
              value={form.meeting_point}
              wrap={isBruselas}
              editing={canEdit}
              editField={
                isBruselas ? (
                  <AreaField
                    value={form.meeting_point ?? ""}
                    onChange={(v) =>
                      setForm((f) => ({ ...f, meeting_point: v }))
                    }
                    rows={5}
                    placeholder={t("tourInfo.meetingPointPlaceholder")}
                  />
                ) : (
                  <input
                    type="text"
                    placeholder={t("tourInfo.meetingPointPlaceholder")}
                    value={form.meeting_point}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, meeting_point: e.target.value }))
                    }
                    className="input input-bordered input-sm flex-1 min-h-10 rounded-xl bg-base-100"
                  />
                )
              }
            />

            <InfoRow
              icon={<Mail size={16} />}
              iconBg="bg-sky-100"
              iconColor="text-sky-600"
              label={courierLabel}
              stackOnMobile
              value={tourLeaderName}
              editing={canEdit}
              editField={
                <div className="flex flex-col sm:flex-row gap-2 flex-1 w-full min-w-0">
                  <select
                    value={form.tour_leader_id ?? ""}
                    onChange={(e) => handleTourLeaderChange(e.target.value)}
                    className="select select-bordered select-sm flex-1 w-full min-h-10 rounded-xl bg-base-100"
                  >
                    <option value="">{t("unassigned")}</option>
                    {(() => {
                      const currentOperator = form.tour_operator_id;
                      if (!currentOperator) {
                        return tourLeaders.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.name}
                          </option>
                        ));
                      }
                      const withOperator = tourLeaders.filter((l) =>
                        leaderOperatorMap.get(l.id)?.has(currentOperator),
                      );
                      const rest = tourLeaders.filter(
                        (l) => !withOperator.includes(l),
                      );
                      return (
                        <>
                          {withOperator.length > 0 && (
                            <optgroup label={t("tourInfo.worksWithOperator")}>
                              {withOperator.map((l) => (
                                <option key={l.id} value={l.id}>
                                  {l.name}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          {rest.length > 0 && (
                            <optgroup label={t("tourInfo.otherCouriers")}>
                              {rest.map((l) => (
                                <option key={l.id} value={l.id}>
                                  {l.name}
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </>
                      );
                    })()}
                  </select>
                  <input
                    type="text"
                    placeholder={t("tourInfo.phonePlaceholder")}
                    value={form.tour_leader_phone ?? ""}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        tour_leader_phone: e.target.value,
                      }))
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
                        ? t("tourInfo.whatsappContactWithPhone", {
                            phone: phoneDisplay,
                          })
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
                      <WhatsappIcon />
                    </span>
                  </a>
                )
              }
            />

            {/* Hora de llegada aproximada (Agenda Brujas): SIEMPRE visible
                (aunque el Sheet no la traiga) y editable, para que la
                coordinadora pueda rellenarla sobre la marcha desde el móvil.
                En Bruselas no se pinta: "Hora y Punto de Encuentro" ya trae
                ambos datos. */}
            {!isBruselas && (
              <InfoRow
                icon={<CalendarClock size={16} />}
                iconBg="bg-teal-100"
                iconColor="text-teal-600"
                label={t("tourInfo.arrivalTime", {
                  defaultValue: "Hora llegada",
                })}
                value={form.arrival_time || null}
                wrap
                editing={canEdit}
                editField={
                  <AreaField
                    value={form.arrival_time ?? ""}
                    onChange={(v) =>
                      setForm((f) => ({ ...f, arrival_time: v }))
                    }
                    rows={2}
                    placeholder="Ej.: 10:30 · tren de las 9:45"
                  />
                }
              />
            )}

            {/* ── Columnas de la Agenda de Bruselas ──
                Solo en sus tours, SIEMPRE visibles aunque estén vacías y
                editables. `wrap` porque suelen ser itinerarios de varias
                líneas. */}
            {isBruselas &&
              BRUSELAS_FIELDS.map(
                ({ key, icon: Icon, iconBg, iconColor, i18n, label, rows }) => (
                  <InfoRow
                    key={key}
                    icon={<Icon size={16} />}
                    iconBg={iconBg}
                    iconColor={iconColor}
                    label={t(i18n, { defaultValue: label })}
                    value={form[key] || null}
                    wrap
                    editing={canEdit}
                    editField={
                      <AreaField
                        value={form[key] ?? ""}
                        onChange={(v) => setForm((f) => ({ ...f, [key]: v }))}
                        rows={rows}
                      />
                    }
                  />
                ),
              )}

            {/* Notas: `wrap` para que se lean completas (varias líneas)
                en vez de cortarse con "…". */}
            <NotesRow
              icon={<StickyNote size={16} />}
              iconBg="bg-orange-100"
              iconColor="text-orange-600"
              label={t("tourInfo.notes")}
              value={form.notes || t("tourInfo.noNotes")}
              hasValue={!!form.notes}
              editing={canEdit}
              editField={
                <textarea
                  value={form.notes}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, notes: e.target.value }))
                  }
                  placeholder={t("tourInfo.notesPlaceholder")}
                  className="textarea textarea-bordered textarea-sm flex-1 rounded-xl bg-base-100"
                  rows={6}
                />
              }
            />

            <InfoRow
              icon={<Clock size={16} />}
              iconBg="bg-slate-100"
              iconColor="text-slate-500"
              label={t("tourInfo.pax")}
              value={String(form.pax ?? 0)}
              editing={canEdit}
              editField={
                <input
                  type="number"
                  min={0}
                  value={form.pax}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, pax: Number(e.target.value) }))
                  }
                  className="input input-bordered input-sm w-24"
                />
              }
            />

            <RadiosRow
              radios={radios}
              onChange={onRadiosChange}
              editing={canEdit}
              guides={guides}
              stock={radioStock}
            />

            {/* Idioma: debajo de Radios, con su bandera. */}
            <InfoRow
              icon={<Languages size={16} />}
              iconBg="bg-cyan-100"
              iconColor="text-cyan-600"
              label={t("tourInfo.language", { defaultValue: "Idioma" })}
              value={languageValue}
              extra={<LanguageFlag language={languageValue} />}
              editing={canEdit}
              editField={
                <div className="flex flex-1 items-center gap-2 min-w-0">
                  <select
                    value={
                      languageLocked ? VISOLUME_LANGUAGE : (form.language ?? "")
                    }
                    disabled={languageLocked}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        language: e.target.value || null,
                      }))
                    }
                    className="select select-bordered select-sm flex-1 min-h-10 rounded-xl bg-base-100 disabled:opacity-60"
                  >
                    <option value="">{t("unassigned")}</option>
                    {/* Si el Sheet trajo un idioma fuera de la lista, se conserva. */}
                    {form.language &&
                      !LANGUAGE_OPTIONS.includes(form.language) && (
                        <option value={form.language}>{form.language}</option>
                      )}
                    {LANGUAGE_OPTIONS.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                  {languageLocked && (
                    <span className="flex items-center gap-1 text-[11px] font-semibold opacity-50 shrink-0">
                      <Lock size={11} />
                      {t("tourInfo.languageLockedVisolume", {
                        defaultValue: "Visolume: siempre Español",
                      })}
                    </span>
                  )}
                </div>
              }
            />

            {/* Briefing (todos los tours): archivos con las instrucciones del
                día. Los sube la coordinadora; el guía los abre o descarga. */}
            <BriefingRow tourId={event.id} isAdmin={isAdmin} />
          </div>
        </section>

        {/* ── Columna derecha: guías + multimedia ── */}
        <section className="min-w-0 flex flex-col overflow-hidden rounded-none lg:rounded-2xl border-y lg:border border-base-content/10 bg-base-100 shadow-none lg:shadow-sm bg-base-100 [html[data-theme='light']_&]:bg-white">
          {/* ── Guías asignados (colapsable) ── */}
          <div>
            <button
              onClick={() => setGuidesExpanded((v) => !v)}
              className="w-full flex items-center gap-3 px-3 sm:px-5 py-4 border-b border-base-content/8 hover:bg-base-content/[0.025] active:bg-base-content/[0.05] transition-colors"
            >
              <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-indigo-50 text-indigo-600">
                <Users size={16} />
              </div>
              <div className="flex-1 text-left">
                <span className="text-xs font-extrabold uppercase tracking-[0.1em] block">
                  {t("guides.title")}
                </span>
                <span className="text-[11px] opacity-40 block mt-0.5">
                  {t("guides.subtitle")}
                </span>
              </div>
              {guidesExpanded ? (
                <ChevronUp size={17} className="opacity-45" />
              ) : (
                <ChevronDown size={17} className="opacity-45" />
              )}
            </button>

            {guidesExpanded && (
              <div className="flex flex-col gap-3 p-3 sm:p-4">
                {/* Sin ningún guía y sin poder asignar (guía normal): solo texto. */}
                {!canManageGuides &&
                  SLOTS.every(({ metaKey }) => !meta[metaKey]) && (
                    <span className="text-sm font-medium opacity-40">
                      {t("unassigned")}
                    </span>
                  )}
                {SLOTS.map(({ slot, labelKey, metaKey }, idx) => {
                  const assignment = assignments[slot];
                  // Solo el primer puesto libre enseña "+ Añadir …": titular y
                  // después back-up 1, 2 y 3, de uno en uno.
                  const firstFree = SLOTS.findIndex((x) => !meta[x.metaKey]);
                  const addLabel =
                    slot === "guide_lead_id"
                      ? t("guides.addLead", {
                          defaultValue: "Añadir guía titular",
                        })
                      : t("guides.addBackup", {
                          n: idx,
                          defaultValue: `Añadir back-up ${idx}`,
                        });
                  const slotGuideRef =
                    (meta[metaKey] as GuideRef | null) ?? null;
                  return (
                    <GuideSlotRow
                      key={slot}
                      label={t(`slotLabels.${labelKey}`)}
                      addLabel={addLabel}
                      showAdd={idx === firstFree}
                      tourLanguage={languageValue}
                      current={(meta[metaKey] as GuideRef | null) ?? null}
                      guides={getGuidesForSlot(slot)}
                      loading={loadingGuideAvailability}
                      assignment={assignment}
                      isMine={
                        !!assignment &&
                        currentGuideId !== null &&
                        assignment.guideId === currentGuideId
                      }
                      rejectedName={
                        assignment?.status === "rejected"
                          ? (guides.find((g) => g.id === assignment.guideId)
                              ?.name ?? null)
                          : null
                      }
                      onAssign={(guideId) =>
                        onAssignGuide(event.id, guideId, slot)
                      }
                      onUnassign={() => onUnassignGuide(event.id, slot)}
                      canAdminConfirm={isAdmin}
                      canManage={canManageGuides}
                      onRespond={respondToAssignment}
                      onAdminConfirm={adminConfirmAssignment}
                      onSendInvite={async (id) => {
                        await sendGuideInvite(id);
                        setInviteSentAt((prev) => ({
                          ...prev,
                          [id]: new Date().toISOString(),
                        }));
                      }}
                      inviteSent={!!assignment && !!inviteSentAt[assignment.id]}
                      billingPanel={
                        // Admin: todas las filas. Guía: solo la suya, sin
                        // selectores (readOnly).
                        slotGuideRef &&
                        (isAdmin || slotGuideRef.id === currentGuideId) ? (
                          <GuideBillingPanel
                            guideId={slotGuideRef.id}
                            tourId={event.id}
                            preview={billingPreview}
                            cancelled={isCancelled}
                            readOnly={!isAdmin}
                          />
                        ) : null
                      }
                    />
                  );
                })}
              </div>
            )}

            {/* Tours que no piden foto ni voucher (p. ej. Visolume): solo el
                botón de finalizar, justo debajo del back-up 3. */}
            {requirements && !needsFiles && (
              <TourAttachments
                key={attachmentsKey}
                tourId={event.id}
                requires={requirements}
              />
            )}
          </div>

          {/* ── Multimedia y finalizar (solo si el tour pide algún archivo) ── */}
          {requirements && needsFiles && (
            <div className="border-t border-base-content/10 mt-1">
              <TourAttachments
                key={attachmentsKey}
                tourId={event.id}
                requires={requirements}
              />
            </div>
          )}
        </section>
      </div>

      {/* ── Revisión de fotos: solo coordinadora y solo tour finalizado ── */}
      {isAdmin && isFinalized && attachments && requirements && (
        <div className="p-0 lg:px-4 lg:pb-4">
          <PhotoReview
            attachments={attachments}
            tourGuides={tourGuides}
            requires={requirements}
          />
        </div>
      )}

      {/* ── Comentario interno: tras la revisión de fotos, solo tour
          finalizado; lo ven la admin y los guías asignados ── */}
      {(isAdmin || isAssignedGuide) && (
        <div className="p-0 lg:px-4 lg:pb-4">
          <TourCommentsBlock
            key={event.id}
            tourId={event.id}
            isAdmin={isAdmin}
            guideId={currentGuideId}
            canWrite={isAssignedGuide}
          />
        </div>
      )}
    </div>
  );
}