import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowLeft,
  Mail,
  MapPin,
  Phone,
  Pencil,
  Save,
  X,
  Loader2,
  Calendar as CalendarIcon,
  CalendarCheck,
  Clock,
  CalendarPlus,
  CalendarX,
  ChevronLeft,
  ChevronRight,
  Info,
  StickyNote,
  Plus,
  ShieldCheck,
  Minus,
} from "lucide-react";
import { supabase } from "../lib/supabaseClient";
import { useAuth } from "../login/AuthContext";
import {
  fetchAvailabilityForRange,
  fetchNotesForRange,
  saveDayNotes,
  type AvailabilityStatus,
  type GuideAvailability,
} from "../Availability/Services/Availability.adapter";
// Ajusta las rutas si tus carpetas se llaman distinto.
import {
  fetchGuideMonthStats,
  type GuideMonthStats,
} from "../Metrics/Services/Metrics.adapter";
import { Avatar, Card } from "../Metrics/MetricsBlocks";
import AvailabilityPickerModal from "../Availability/AvailabilityPickerModal";
import DayNoteModal from "../Availability/DayNoteModal";
import GuideTourCard, {
  fetchGuideTours,
  type GuideCalendarTour,
} from "./GuideTourCard";
// Ajusta estas rutas si tu carpeta de calendario se llama distinto.
import EventPage from "../Calendars/Events/EventPage";
import { useSupabaseEvents } from "../Calendars/Services/UseSupabaseEvents";

interface Guide {
  id: string;
  name: string;
  email: string | null;
  city: string | null;
  languages: string[] | null;
  phone: string | null;
  fixed_days: string[] | null;
  notes: string | null;
  user_id: string | null;
  created_at: string | null;
  avatar_url?: string | null;
  radio_quantity: number;
}

type GuidePatch = Partial<
  Pick<
    Guide,
    | "name"
    | "email"
    | "city"
    | "phone"
    | "languages"
    | "fixed_days"
    | "notes"
    | "radio_quantity"
  >
>;

type ProfileRole = "admin" | "guide";
type BoxField = "fixed_days" | "notes";

interface GuideDetailViewProps {
  guideId: string;
  onBack: () => void;
  // Ya no se usa: al pulsar una tarjeta el tour se abre aquí mismo
  // (TourEventView). Se deja opcional para no romper al padre si aún la pasa.
  onSelectTour?: (tourId: string) => void;
}

const MESES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

const DIAS = ["LU", "MA", "MI", "JU", "VI", "SÁ", "DO"];

const ORANGE_GRADIENT = "linear-gradient(135deg, #ff6b35, #f59e0b)";
const SURFACE = "bg-base-100 [html[data-theme='light']_&]:bg-white";

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function toDateString(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}`;
}

function parseDateString(dateString: string): Date {
  const [year, month, day] = dateString.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function getTodayString(): string {
  return toDateString(new Date());
}

function getMonthRange(year: number, month: number) {
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);

  return {
    from: toDateString(firstDay),
    to: toDateString(lastDay),
  };
}

function getCalendarDays(year: number, month: number): Date[] {
  const firstDay = new Date(year, month, 1);

  // JS: domingo = 0. Convertimos a lunes = 0.
  const mondayOffset = (firstDay.getDay() + 6) % 7;

  const gridStart = new Date(year, month, 1 - mondayOffset);
  const days: Date[] = [];

  for (let i = 0; i < 42; i++) {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + i);
    days.push(date);
  }

  return days;
}

function formatPhoneForWhatsApp(phone: string | null): string | null {
  if (!phone) return null;

  const cleaned = phone.replace(/[^\d+]/g, "");

  if (!cleaned) return null;

  return cleaned.startsWith("+") ? cleaned : `32${cleaned.replace(/^0+/, "")}`;
}

function availabilityLabel(
  availability: GuideAvailability | undefined,
): string {
  if (!availability) return "Sin marcar";

  if (availability.status === "blocked") {
    return "Bloqueado";
  }

  if (availability.shift === "FULL") {
    return "Disponible todo el día";
  }

  if (availability.shift === "AM") {
    return "Disponible mañana";
  }

  return "Disponible tarde";
}

function WhatsAppIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.372-.025-.521-.075-.149-.669-1.611-.916-2.206-.242-.579-.487-.5-.67-.51-.173-.008-.372-.01-.57-.01-.198 0-.52.075-.792.372-.272.298-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.095 3.2 5.076 4.487.709.306 1.262.489 1.694.626.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982 1-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.887 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.304-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.478-8.413" />
    </svg>
  );
}

// Walkie talkie: antena, cuerpo, altavoz y botón. Mismo trazo que lucide.
function WalkieTalkieIcon({
  size = 16,
  className,
}: {
  size?: number;
  className?: string;
}) {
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
      className={className}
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

// ─── IDIOMAS CON BANDERA ────────────────────────────────────────────────────
// Se reconoce el idioma por nombre (en español o inglés) o por código, sin
// importar mayúsculas ni tildes, y se pinta la bandera redonda como en el
// tablero semanal. Si el idioma no está en la lista, solo sale el texto.
// Las banderas se cargan de flagcdn.com; si prefieres tenerlas en local,
// cambia FLAG_URL por tus propias imágenes.
const FLAG_URL = (code: string, width: 40 | 80) =>
  `https://flagcdn.com/w${width}/${code}.png`;

const LANGUAGE_FLAG_CODES: Record<string, string> = {
  espanol: "es",
  castellano: "es",
  spanish: "es",
  es: "es",
  ingles: "gb",
  english: "gb",
  en: "gb",
  frances: "fr",
  french: "fr",
  fr: "fr",
  aleman: "de",
  german: "de",
  de: "de",
  italiano: "it",
  italian: "it",
  it: "it",
  portugues: "pt",
  portuguese: "pt",
  pt: "pt",
  neerlandes: "nl",
  holandes: "nl",
  flamenco: "be",
  dutch: "nl",
  nl: "nl",
  catalan: "es-ct",
  ca: "es-ct",
  ruso: "ru",
  russian: "ru",
  ru: "ru",
  chino: "cn",
  chinese: "cn",
  zh: "cn",
  japones: "jp",
  japanese: "jp",
  ja: "jp",
  arabe: "sa",
  arabic: "sa",
  ar: "sa",
};

function flagCodeFor(language: string): string | null {
  const key = language
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return LANGUAGE_FLAG_CODES[key] ?? null;
}

function LanguageChip({ language }: { language: string }) {
  const code = flagCodeFor(language);
  const [broken, setBroken] = useState(false);

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-base-content/10 bg-base-200/60 py-1 pl-1.5 pr-3 text-xs font-semibold">
      {code && !broken && (
        <img
          src={FLAG_URL(code, 40)}
          srcSet={`${FLAG_URL(code, 80)} 2x`}
          alt=""
          className="h-4 w-4 shrink-0 rounded-full object-cover"
          onError={() => setBroken(true)}
        />
      )}
      {!code || broken ? <span className="pl-1.5" /> : null}
      {language}
    </span>
  );
}

// ─── FILA DE INFORMACIÓN (icono en cuadro + etiqueta + valor) ───────────────
function InfoLine({
  icon,
  tint,
  label,
  children,
}: {
  icon: React.ReactNode;
  tint: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 text-left">
      <div
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tint}`}
      >
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-base-content/40">
          {label}
        </div>
        <div className="min-w-0 text-sm font-semibold">{children}</div>
      </div>
    </div>
  );
}

// ─── SELECTOR GUÍA / ADMIN ──────────────────────────────────────────────────
function RoleSwitch({
  role,
  canEdit,
  saving,
  onChange,
}: {
  role: ProfileRole;
  canEdit: boolean;
  saving: boolean;
  onChange: (next: ProfileRole) => void;
}) {
  if (!canEdit) {
    return (
      <span
        className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold uppercase tracking-widest ${
          role === "admin"
            ? "bg-primary/10 text-primary"
            : "bg-base-200 text-base-content/50"
        }`}
      >
        {role === "admin" ? "Admin" : "Guía"}
      </span>
    );
  }

  const base =
    "rounded-full px-3.5 py-1.5 text-xs font-bold transition-all active:scale-95 disabled:opacity-60";

  return (
    <div className="inline-flex items-center gap-2">
      <div className="inline-flex rounded-full bg-base-200 p-1">
        <button
          type="button"
          disabled={saving}
          onClick={() => onChange("guide")}
          aria-pressed={role === "guide"}
          className={`${base} ${
            role === "guide"
              ? "bg-slate-900 text-white shadow-sm"
              : "text-base-content/50 hover:text-base-content"
          }`}
        >
          Guía
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => onChange("admin")}
          aria-pressed={role === "admin"}
          className={`${base} ${
            role === "admin"
              ? "bg-primary text-primary-content shadow-sm"
              : "text-base-content/50 hover:text-base-content"
          }`}
        >
          Admin
        </button>
      </div>
      {saving && (
        <Loader2 className="h-3.5 w-3.5 animate-spin text-base-content/40" />
      )}
    </div>
  );
}

// ─── TOGGLE DE RADIOS + CANTIDAD ────────────────────────────────────────────
// quantity 0 = sin radios. Al activar se guarda 1; el stepper ajusta de 1 a 99.
function RadioControl({
  quantity,
  saving,
  align,
  onChange,
}: {
  quantity: number;
  saving: boolean;
  align: "start" | "end" | "center";
  onChange: (next: number) => void;
}) {
  const active = quantity > 0;
  const alignClass =
    align === "end"
      ? "items-end"
      : align === "center"
        ? "items-center"
        : "items-start";

  return (
    <div className={`flex flex-col gap-2 ${alignClass}`}>
      <button
        type="button"
        role="switch"
        aria-checked={active}
        aria-label="Este guía tiene radios"
        disabled={saving}
        onClick={() => onChange(active ? 0 : 1)}
        className={`flex items-center gap-2.5 rounded-full py-1.5 pl-1.5 pr-3 text-xs font-bold transition-all active:scale-95 disabled:opacity-60 ${
          active
            ? "text-white shadow-md shadow-orange-200/60"
            : "bg-base-200 text-base-content/60 hover:text-base-content"
        }`}
        style={active ? { background: ORANGE_GRADIENT } : undefined}
      >
        <span
          className={`flex h-6 w-6 items-center justify-center rounded-full ${
            active ? "bg-white/25" : "bg-base-content/10"
          }`}
        >
          <WalkieTalkieIcon size={14} />
        </span>
        Radios
        <span
          className={`relative h-5 w-9 rounded-full transition-colors ${
            active ? "bg-white/40" : "bg-base-content/20"
          }`}
        >
          <span
            className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
              active ? "left-[18px]" : "left-0.5"
            }`}
          />
        </span>
      </button>

      {active && (
        <div
          className="flex items-center gap-1 rounded-full p-1 text-white shadow-md shadow-orange-200/60"
          style={{ background: ORANGE_GRADIENT }}
        >
          <button
            type="button"
            disabled={saving || quantity <= 1}
            onClick={() => onChange(quantity - 1)}
            aria-label="Una radio menos"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-white/25 transition active:scale-90 disabled:opacity-40"
          >
            <Minus size={14} />
          </button>

          <div className="flex min-w-[3.25rem] flex-col items-center leading-none">
            <span className="text-base font-black tabular-nums">
              {quantity}
            </span>
            <span className="text-[9px] font-bold uppercase tracking-wider opacity-80">
              {quantity === 1 ? "radio" : "radios"}
            </span>
          </div>

          <button
            type="button"
            disabled={saving || quantity >= 99}
            onClick={() => onChange(quantity + 1)}
            aria-label="Una radio más"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-white/25 transition active:scale-90 disabled:opacity-40"
          >
            <Plus size={14} />
          </button>
        </div>
      )}
    </div>
  );
}

// ─── FOTO / INICIAL CON INSIGNIAS ───────────────────────────────────────────
// Izquierda: escudo si es admin. Derecha: radios con su cantidad.
function AvatarWithBadges({
  name,
  photoUrl,
  isAdminRole,
  radios,
}: {
  name: string;
  photoUrl: string | null;
  isAdminRole: boolean;
  radios: number;
}) {
  return (
    <div className="relative shrink-0">
      <Avatar profile={{ name, photoUrl }} size={104} />

      {isAdminRole && (
        <span
          title="Administrador"
          className="absolute -bottom-1 -left-1 flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-white shadow-lg ring-[3px] ring-base-100"
        >
          <ShieldCheck size={16} />
        </span>
      )}

      {radios > 0 && (
        <span
          title={`${radios} ${radios === 1 ? "radio" : "radios"}`}
          className="absolute -bottom-1 -right-1 flex h-8 items-center gap-1 rounded-full pl-2 pr-2.5 text-white shadow-lg ring-[3px] ring-base-100"
          style={{ background: ORANGE_GRADIENT }}
        >
          <WalkieTalkieIcon size={14} />
          <span className="text-xs font-black tabular-nums">{radios}</span>
        </span>
      )}
    </div>
  );
}

// ─── CAJA NARANJA (Días fijos / Notas) CON LÁPIZ PARA EDITAR ────────────────
function OrangeBox({
  title,
  icon,
  editing,
  saving,
  onEdit,
  onCancel,
  onSave,
  editor,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  editing: boolean;
  saving: boolean;
  onEdit: () => void;
  onCancel: () => void;
  onSave: () => void;
  editor: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div
      className="relative flex flex-col gap-3 overflow-hidden rounded-3xl p-5 text-white shadow-lg shadow-orange-200/60"
      style={{ background: ORANGE_GRADIENT }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-white/20 blur-2xl"
      />

      <div className="relative flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="opacity-90">{icon}</span>
          <span className="truncate text-[11px] font-bold uppercase tracking-widest opacity-90">
            {title}
          </span>
        </div>

        {!editing && (
          <button
            type="button"
            onClick={onEdit}
            aria-label={`Editar ${title}`}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/20 transition hover:bg-white/30 active:scale-95"
          >
            <Pencil size={14} />
          </button>
        )}
      </div>

      <div className="relative">
        {editing ? (
          <div className="flex flex-col gap-3">
            {editor}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onCancel}
                disabled={saving}
                className="flex-1 rounded-xl bg-white/20 py-2 text-xs font-bold transition hover:bg-white/30 active:scale-95 disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={onSave}
                disabled={saving}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-white py-2 text-xs font-bold text-orange-600 transition hover:bg-white/90 active:scale-95 disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                Guardar
              </button>
            </div>
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  );
}

// ─── PANTALLA COMPLETA DE UN DÍA (solo móvil) ───────────────────────────────
// Se abre al tocar un día con tours o con nota. Desde aquí se abre cada tour
// o se edita la nota.
function DayEventsModal({
  dateISO,
  availability,
  tours,
  note,
  isPast,
  onClose,
  onSelectTour,
  onEditNote,
}: {
  dateISO: string;
  availability: GuideAvailability | undefined;
  tours: GuideCalendarTour[];
  note: string | undefined;
  isPast: boolean;
  onClose: () => void;
  onSelectTour?: (tourId: string) => void;
  onEditNote: () => void;
}) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  const title = useMemo(() => {
    const label = new Intl.DateTimeFormat("es", {
      weekday: "long",
      day: "numeric",
      month: "long",
    }).format(parseDateString(dateISO));
    return `${label.charAt(0).toUpperCase()}${label.slice(1)}`;
  }, [dateISO]);

  function finish(action: () => void) {
    setVisible(false);
    setTimeout(action, 220);
  }

  const badgeClass = !availability
    ? "bg-base-200 text-base-content/50"
    : availability.status === "blocked"
      ? "bg-rose-500/15 text-rose-600"
      : availability.shift === "FULL"
        ? "bg-emerald-500/15 text-emerald-600"
        : "bg-teal-500/15 text-teal-600";

  return (
    <div className="fixed inset-0 z-[10000] md:hidden">
      <div
        className={`absolute inset-0 bg-black/50 transition-opacity duration-200 ${
          visible ? "opacity-100" : "opacity-0"
        }`}
        onClick={() => finish(onClose)}
      />

      <div
        className={`absolute inset-0 flex flex-col transition-all duration-300 ease-out ${SURFACE} ${
          visible ? "translate-y-0 opacity-100" : "translate-y-8 opacity-0"
        }`}
      >
        <div className="flex shrink-0 items-center gap-3 border-b border-base-content/10 px-4 py-4">
          <button
            type="button"
            onClick={() => finish(onClose)}
            className="btn btn-ghost btn-circle"
            aria-label="Cerrar"
          >
            <ArrowLeft size={24} />
          </button>

          <div className="min-w-0">
            <h2 className="truncate text-xl font-black leading-tight tracking-tight">
              {title}
            </h2>
            <span
              className={`mt-1 inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badgeClass}`}
            >
              {availabilityLabel(availability)}
            </span>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-5">
          {/* Tours */}
          <section className="flex flex-col gap-2.5">
            <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-base-content/50">
              <CalendarCheck size={14} />
              Tours
              <span className="rounded-full bg-base-200 px-2 py-0.5 text-[10px]">
                {tours.length}
              </span>
            </h3>

            {tours.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-base-content/15 p-4 text-center text-xs text-base-content/40">
                Sin tours este día.
              </p>
            ) : (
              tours.map((t) => (
                <div
                  key={t.id}
                  className="rounded-2xl border border-base-content/10 bg-base-200/30 p-2"
                >
                  <GuideTourCard
                    tour={t}
                    variant="full"
                    isPast={isPast}
                    onSelect={
                      onSelectTour
                        ? () => finish(() => onSelectTour(t.id))
                        : undefined
                    }
                  />
                </div>
              ))
            )}
          </section>

          {/* Nota */}
          <section className="flex flex-col gap-2.5">
            <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-base-content/50">
              <StickyNote size={14} />
              Nota
            </h3>

            {note ? (
              <button
                type="button"
                onClick={onEditNote}
                className="flex items-start gap-3 rounded-2xl border border-sky-200 bg-sky-50 p-4 text-left active:scale-[0.99]"
              >
                <p className="flex-1 whitespace-pre-wrap break-words text-sm text-slate-700">
                  {note}
                </p>
                <Pencil size={15} className="mt-0.5 shrink-0 text-sky-600" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onEditNote}
                className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-sky-300 p-4 text-sm font-bold text-sky-600 active:scale-[0.99]"
              >
                <Plus size={16} />
                Añadir nota
              </button>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

// ─── ELEGIR EL DÍA PARA UNA NOTA ────────────────────────────────────────────
// Se abre con el botón "Añadir nota" (entre añadir disponibilidad y bloquear
// fechas): un calendario del mes, se toca un día y se abre el modal de la
// nota. Los días que ya tienen nota llevan un punto azul y, al elegirlos, la
// nota se abre para editarla.
function NoteDayPickerModal({
  guideId,
  initialYear,
  initialMonth,
  onPick,
  onClose,
}: {
  guideId: string;
  initialYear: number;
  initialMonth: number;
  onPick: (dateISO: string, existingText: string) => void;
  onClose: () => void;
}) {
  const [visible, setVisible] = useState(false);
  const [cursor, setCursor] = useState({
    year: initialYear,
    month: initialMonth,
  });
  const [monthNotes, setMonthNotes] = useState<Record<string, string>>({});
  const todayStr = getTodayString();

  useEffect(() => {
    const raf = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  // Notas del mes que se está viendo (para marcar los días que ya tienen).
  useEffect(() => {
    let cancelled = false;
    const { from, to } = getMonthRange(cursor.year, cursor.month);
    fetchNotesForRange(guideId, from, to)
      .then((m) => {
        if (!cancelled) setMonthNotes(m);
      })
      .catch(() => {
        if (!cancelled) setMonthNotes({});
      });
    return () => {
      cancelled = true;
    };
  }, [guideId, cursor.year, cursor.month]);

  const days = useMemo(
    () => getCalendarDays(cursor.year, cursor.month),
    [cursor.year, cursor.month],
  );

  function shift(delta: number) {
    setCursor((c) => {
      const d = new Date(c.year, c.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  }

  function finish(action: () => void) {
    setVisible(false);
    setTimeout(action, 220);
  }

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-0 md:p-4">
      <div
        className={`absolute inset-0 bg-black/50 backdrop-blur-[2px] transition-opacity duration-200 ${
          visible ? "opacity-100" : "opacity-0"
        }`}
        onClick={() => finish(onClose)}
      />

      <div
        className={`relative flex h-full w-full flex-col shadow-2xl transition-all duration-300 ease-out md:h-auto md:max-w-md md:rounded-3xl ${SURFACE} ${
          visible ? "scale-100 opacity-100" : "scale-95 opacity-0"
        }`}
      >
        <div className="flex shrink-0 items-center gap-3 border-b border-base-content/10 px-5 py-4">
          <button
            type="button"
            onClick={() => finish(onClose)}
            className="btn btn-ghost btn-circle"
            aria-label="Cerrar"
          >
            <ArrowLeft size={24} />
          </button>

          <div>
            <h2 className="text-xl font-black leading-tight tracking-tight">
              Añadir nota
            </h2>
            <p className="text-xs text-base-content/50">Elige un día</p>
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-4 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 md:flex-none">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => shift(-1)}
              className="btn btn-sm btn-ghost btn-circle"
              aria-label="Mes anterior"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <h3 className="text-base font-semibold">
              {MESES[cursor.month]} {cursor.year}
            </h3>

            <button
              type="button"
              onClick={() => shift(1)}
              className="btn btn-sm btn-ghost btn-circle"
              aria-label="Mes siguiente"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1">
            {DIAS.map((day) => (
              <div
                key={day}
                className="py-1 text-center text-[10px] font-semibold uppercase tracking-wide text-base-content/40"
              >
                {day}
              </div>
            ))}

            {days.map((date) => {
              const iso = toDateString(date);

              if (date.getMonth() !== cursor.month) {
                return <div key={iso} />;
              }

              const hasNote = !!monthNotes[iso];
              const isToday = iso === todayStr;

              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() =>
                    finish(() => onPick(iso, monthNotes[iso] ?? ""))
                  }
                  className={[
                    "relative flex aspect-square items-center justify-center rounded-2xl text-sm font-semibold transition active:scale-95",
                    hasNote
                      ? "bg-sky-50 text-sky-700 hover:bg-sky-100"
                      : "hover:bg-base-200",
                    isToday
                      ? "ring-2 ring-primary ring-offset-1 ring-offset-base-100"
                      : "",
                  ].join(" ")}
                >
                  {date.getDate()}
                  {hasNote && (
                    <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-sky-500" />
                  )}
                </button>
              );
            })}
          </div>

          <p className="flex items-center gap-1.5 text-[11px] text-base-content/40">
            <span className="h-2 w-2 rounded-full bg-sky-500" />
            Los días con punto ya tienen una nota.
          </p>
        </div>
      </div>
    </div>
  );
}

// ─── TOUR ABIERTO DESDE UNA TARJETA DEL CALENDARIO ──────────────────────────
// La misma pantalla que abre CalendarView (EventPage, con EventBody dentro) y
// los mismos handlers de useSupabaseEvents. Es un componente aparte para que la
// lista de eventos solo se descargue cuando de verdad se abre un tour.
function TourEventView({
  tourId,
  onClose,
}: {
  tourId: string;
  onClose: () => void;
}) {
  const {
    events,
    loading,
    refetch,
    updateEvent,
    removeEvent,
    assignGuide,
    unassignGuide,
  } = useSupabaseEvents();

  const event = events.find((e) => e.id === tourId) ?? null;
  const refetchedRef = useRef(false);

  // Si el tour no está en la lista (p. ej. se acaba de asignar y la lista se
  // cargó antes), se recarga una sola vez.
  useEffect(() => {
    if (loading || event || refetchedRef.current) return;
    refetchedRef.current = true;
    refetch();
  }, [loading, event, refetch]);

  if (!event) {
    return (
      <div className="flex h-full min-h-[300px] flex-col items-center justify-center gap-3 text-base-content/50">
        {loading ? (
          <>
            <Loader2 className="h-6 w-6 animate-spin" />
            <span className="text-sm">Cargando tour...</span>
          </>
        ) : (
          <>
            <p className="text-sm">No se encontró el tour.</p>
            <button
              type="button"
              onClick={onClose}
              className="btn btn-sm btn-ghost"
            >
              <ArrowLeft className="h-4 w-4" />
              Volver
            </button>
          </>
        )}
      </div>
    );
  }

  return (
    <EventPage
      event={event}
      onBack={onClose}
      onDelete={(eventId) => {
        removeEvent(eventId);
      }}
      onUpdate={updateEvent}
      onAssignGuide={assignGuide}
      onUnassignGuide={unassignGuide}
    />
  );
}

function GuideDetailView({ guideId, onBack }: GuideDetailViewProps) {
  const { isAdmin } = useAuth();
  const isMobile = useIsMobile();

  const [guide, setGuide] = useState<Guide | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Edición del bloque principal (nombre, email, teléfono, ciudad, idiomas)
  const [editing, setEditing] = useState(false);
  // Edición de las cajas naranjas (una a la vez)
  const [boxEditing, setBoxEditing] = useState<BoxField | null>(null);
  const [boxDraft, setBoxDraft] = useState("");

  const [form, setForm] = useState({
    name: "",
    email: "",
    city: "",
    phone: "",
    languages: "",
  });

  // ─────────────────────────────────────────────────────────────────────────
  // ROL DEL PERFIL
  // ─────────────────────────────────────────────────────────────────────────

  const [guideRole, setGuideRole] = useState<ProfileRole>("guide");
  const [roleSaving, setRoleSaving] = useState(false);
  const [roleError, setRoleError] = useState<string | null>(null);

  // ─────────────────────────────────────────────────────────────────────────
  // CALENDARIO
  // ─────────────────────────────────────────────────────────────────────────

  const today = useMemo(() => getTodayString(), []);

  const [calendarDate, setCalendarDate] = useState(() => {
    const now = new Date();

    return {
      year: now.getFullYear(),
      month: now.getMonth(),
    };
  });

  const [availability, setAvailability] = useState<
    Record<string, GuideAvailability>
  >({});

  const [availabilityLoading, setAvailabilityLoading] = useState(true);
  const [availabilityError, setAvailabilityError] = useState<string | null>(
    null,
  );

  const [pickerMode, setPickerMode] = useState<AvailabilityStatus | null>(null);

  // Selector de día para añadir una nota (botón "Añadir nota")
  const [notePickerOpen, setNotePickerOpen] = useState(false);

  // Notas por día, métricas del mes y burbuja flotante (solo escritorio)
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [monthStats, setMonthStats] = useState<GuideMonthStats | null>(null);
  const [bubble, setBubble] = useState({ text: "", x: 0, y: 0, show: false });

  // Día cuyo modal de eventos está abierto (solo móvil) y día cuya nota se edita
  const [dayModal, setDayModal] = useState<string | null>(null);
  const [noteDay, setNoteDay] = useState<string | null>(null);

  // Tour abierto desde una tarjeta (EventPage se pinta en lugar del perfil, pero
  // el perfil sigue montado: al volver se conserva el mes que se estaba viendo).
  const [openTourId, setOpenTourId] = useState<string | null>(null);

  // Pulsación larga en un día vacío (móvil) para añadir una nota
  const pressTimer = useRef<number | null>(null);

  // ─────────────────────────────────────────────────────────────────────────
  // CARGAR GUÍA + PERFIL
  // ─────────────────────────────────────────────────────────────────────────

  function syncForm(g: Guide) {
    setForm({
      name: g.name ?? "",
      email: g.email ?? "",
      city: g.city ?? "",
      phone: g.phone ?? "",
      languages: g.languages?.join(", ") ?? "",
    });
  }

  const loadGuide = useCallback(async () => {
    setLoading(true);
    setError(null);
    setRoleError(null);

    const { data, error: guideError } = await supabase
      .from("guides")
      .select("*")
      .eq("id", guideId)
      .single();

    if (guideError) {
      console.error("Error cargando guía:", guideError.message);
      setError("No se pudo cargar la información del guía.");
      setLoading(false);
      return;
    }

    const loadedGuide = data as Guide;

    let avatarUrl: string | null = loadedGuide.avatar_url ?? null;

    // El rol y la foto viven en profiles, no en guides.
    // guides.user_id → profiles.id
    if (loadedGuide.user_id) {
      const { data: profileData, error: profileError } = await supabase
        .from("profiles")
        .select("role, avatar_url")
        .eq("id", loadedGuide.user_id)
        .maybeSingle();

      if (profileError) {
        console.error("Error cargando datos del perfil:", profileError.message);
      }

      setGuideRole(profileData?.role === "admin" ? "admin" : "guide");

      avatarUrl = profileData?.avatar_url ?? null;
    } else {
      setGuideRole("guide");
    }

    // Guardamos la foto del perfil dentro del objeto guide
    // para poder utilizarla directamente en el JSX.
    const withAvatar = { ...loadedGuide, avatar_url: avatarUrl };
    setGuide(withAvatar);
    syncForm(withAvatar);

    setLoading(false);
  }, [guideId]);

  useEffect(() => {
    void loadGuide();
  }, [loadGuide]);

  // ─────────────────────────────────────────────────────────────────────────
  // CARGAR DISPONIBILIDAD DEL MES
  // ─────────────────────────────────────────────────────────────────────────

  const loadAvailability = useCallback(async () => {
    setAvailabilityLoading(true);
    setAvailabilityError(null);

    const { from, to } = getMonthRange(calendarDate.year, calendarDate.month);

    try {
      const data = await fetchAvailabilityForRange(guideId, from, to);

      setAvailability(data);
    } catch (err) {
      console.error("Error cargando disponibilidad:", err);

      setAvailabilityError(
        err instanceof Error
          ? err.message
          : "No se pudo cargar la disponibilidad.",
      );
    } finally {
      setAvailabilityLoading(false);
    }
  }, [guideId, calendarDate.year, calendarDate.month]);

  useEffect(() => {
    void loadAvailability();
  }, [loadAvailability]);

  const [tours, setTours] = useState<GuideCalendarTour[]>([]);

  const loadTours = useCallback(async () => {
    // El grid muestra 42 días (incluye días de los meses vecinos): se piden todos.
    const days = getCalendarDays(calendarDate.year, calendarDate.month);
    try {
      setTours(
        await fetchGuideTours(
          guideId,
          toDateString(days[0]),
          toDateString(days[41]),
        ),
      );
    } catch (err) {
      console.error("Error cargando tours del guía:", err);
      setTours([]);
    }
  }, [guideId, calendarDate.year, calendarDate.month]);

  useEffect(() => {
    void loadTours();
  }, [loadTours]);

  const toursByDate = useMemo(() => {
    const map: Record<string, GuideCalendarTour[]> = {};
    for (const t of tours) (map[t.date] ??= []).push(t);
    return map;
  }, [tours]);

  // ─────────────────────────────────────────────────────────────────────────
  // NOTAS DEL GUÍA (mismo rango de 42 días que los tours)
  // ─────────────────────────────────────────────────────────────────────────

  useEffect(() => {
    let cancelled = false;
    const days = getCalendarDays(calendarDate.year, calendarDate.month);
    fetchNotesForRange(guideId, toDateString(days[0]), toDateString(days[41]))
      .then((m) => {
        if (!cancelled) setNotes(m);
      })
      .catch(() => {
        if (!cancelled) setNotes({});
      });
    return () => {
      cancelled = true;
    };
  }, [guideId, calendarDate.year, calendarDate.month]);

  const monthNotes = useMemo(() => {
    const prefix = `${calendarDate.year}-${pad(calendarDate.month + 1)}`;
    return Object.entries(notes)
      .filter(([iso]) => iso.startsWith(prefix))
      .sort(([a], [b]) => a.localeCompare(b));
  }, [notes, calendarDate.year, calendarDate.month]);

  // Guarda (o borra, si el texto va vacío) la nota de un día.
  async function saveNote(date: string, text: string) {
    try {
      await saveDayNotes(guideId, { [date]: text });
      const clean = text.trim();
      setNotes((current) => {
        const next = { ...current };
        if (clean) next[date] = clean;
        else delete next[date];
        return next;
      });
    } catch (err) {
      console.error("Error guardando nota:", err);
      setError(
        err instanceof Error ? err.message : "No se pudo guardar la nota.",
      );
    } finally {
      setNoteDay(null);
    }
  }

  function showBubble(event: React.MouseEvent<HTMLElement>, text: string) {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.min(
      Math.max(rect.left + rect.width / 2, 140),
      window.innerWidth - 140,
    );
    setBubble({ text, x, y: rect.top, show: true });
  }

  function hideBubble() {
    setBubble((current) => ({ ...current, show: false }));
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PULSACIÓN LARGA EN DÍAS VACÍOS (solo móvil)
  // Un toque normal en un día vacío no hace nada, para poder hacer scroll con
  // el dedo sin abrir nada; si el dedo se mueve el navegador cancela el gesto.
  // ─────────────────────────────────────────────────────────────────────────

  function clearPress() {
    if (pressTimer.current !== null) {
      window.clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
  }

  function startPress(dateString: string) {
    clearPress();
    pressTimer.current = window.setTimeout(() => {
      pressTimer.current = null;
      navigator.vibrate?.(10);
      setNoteDay(dateString);
    }, 550);
  }

  useEffect(() => clearPress, []);

  // ─────────────────────────────────────────────────────────────────────────
  // MÉTRICAS DEL MES
  // ─────────────────────────────────────────────────────────────────────────

  useEffect(() => {
    let cancelled = false;
    setMonthStats(null);
    fetchGuideMonthStats(guideId, calendarDate.year, calendarDate.month)
      .then((s) => {
        if (!cancelled) setMonthStats(s);
      })
      .catch(() => {
        if (!cancelled) setMonthStats({ total: 0, asLead: 0, asBackup: 0 });
      });
    return () => {
      cancelled = true;
    };
  }, [guideId, calendarDate.year, calendarDate.month]);

  // ─────────────────────────────────────────────────────────────────────────
  // NAVEGACIÓN DEL MES
  // ─────────────────────────────────────────────────────────────────────────

  function goToPreviousMonth() {
    hideBubble();
    setCalendarDate((current) => {
      if (current.month === 0) {
        return {
          year: current.year - 1,
          month: 11,
        };
      }

      return {
        year: current.year,
        month: current.month - 1,
      };
    });
  }

  function goToNextMonth() {
    hideBubble();
    setCalendarDate((current) => {
      if (current.month === 11) {
        return {
          year: current.year + 1,
          month: 0,
        };
      }

      return {
        year: current.year,
        month: current.month + 1,
      };
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // GUARDAR DATOS DEL GUÍA
  // ─────────────────────────────────────────────────────────────────────────

  async function updateGuide(patch: GuidePatch): Promise<boolean> {
    if (!guide) return false;

    setSaving(true);
    setError(null);

    const { data, error: updateError } = await supabase
      .from("guides")
      .update(patch)
      .eq("id", guide.id)
      .select("*")
      .single();

    setSaving(false);

    if (updateError) {
      console.error("Error actualizando guía:", updateError.message);
      setError(`No se pudo guardar la información: ${updateError.message}`);
      return false;
    }

    // Conservamos la foto del perfil, que no viene de guides.
    setGuide({ ...(data as Guide), avatar_url: guide.avatar_url });
    return true;
  }

  const splitList = (value: string) =>
    value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

  async function handleSaveProfile() {
    const languages = splitList(form.languages);

    const ok = await updateGuide({
      name: form.name.trim(),
      email: form.email.trim() || null,
      city: form.city.trim() || null,
      phone: form.phone.trim() || null,
      languages: languages.length ? languages : null,
    });

    if (ok) setEditing(false);
  }

  function handleCancelEdit() {
    if (guide) syncForm(guide);
    setEditing(false);
  }

  function startBoxEdit(field: BoxField) {
    if (!guide) return;
    setBoxDraft(
      field === "fixed_days"
        ? (guide.fixed_days?.join(", ") ?? "")
        : (guide.notes ?? ""),
    );
    setBoxEditing(field);
  }

  async function handleSaveBox() {
    if (!boxEditing) return;

    const ok =
      boxEditing === "fixed_days"
        ? await updateGuide({
            fixed_days: splitList(boxDraft).length ? splitList(boxDraft) : null,
          })
        : await updateGuide({ notes: boxDraft.trim() || null });

    if (ok) setBoxEditing(null);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // CAMBIAR ROL ADMIN / GUÍA
  // ─────────────────────────────────────────────────────────────────────────

  async function changeRole(nextRole: ProfileRole) {
    if (!guide?.user_id || !isAdmin || roleSaving || nextRole === guideRole) {
      return;
    }

    const previousRole = guideRole;

    setRoleSaving(true);
    setRoleError(null);
    setGuideRole(nextRole);

    const { error: updateError } = await supabase
      .from("profiles")
      .update({
        role: nextRole,
      })
      .eq("id", guide.user_id);

    if (updateError) {
      console.error("Error actualizando rol:", updateError.message);

      setGuideRole(previousRole);
      setRoleError(`No se pudo cambiar el rol: ${updateError.message}`);
    }

    setRoleSaving(false);
  }

  async function setRadios(next: number) {
    const value = Math.min(99, Math.max(0, Math.round(next)));
    await updateGuide({ radio_quantity: value });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // ESTADÍSTICAS DE DISPONIBILIDAD
  // ─────────────────────────────────────────────────────────────────────────

  const availabilityStats = useMemo(() => {
    let available = 0;
    let blocked = 0;
    let full = 0;

    Object.values(availability).forEach((item) => {
      if (item.status === "blocked") {
        blocked++;
        return;
      }

      available++;

      if (item.shift === "FULL") {
        full++;
      }
    });

    return {
      available,
      blocked,
      full,
    };
  }, [availability]);

  const calendarDays = useMemo(
    () => getCalendarDays(calendarDate.year, calendarDate.month),
    [calendarDate.year, calendarDate.month],
  );

  const whatsappPhone = formatPhoneForWhatsApp(guide?.phone ?? null);

  // ─────────────────────────────────────────────────────────────────────────
  // LOADING PRINCIPAL
  // ─────────────────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="flex h-full min-h-[500px] items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-base-content/50">
          <Loader2 className="h-7 w-7 animate-spin" />
          <span className="text-sm">Cargando guía...</span>
        </div>
      </div>
    );
  }

  if (!guide) {
    return (
      <div className="flex h-full min-h-[500px] flex-col items-center justify-center gap-4">
        <div className="rounded-full bg-error/10 p-4 text-error">
          <Info className="h-6 w-6" />
        </div>

        <p className="text-sm text-base-content/60">
          {error ?? "No se encontró el guía."}
        </p>

        {/* Volver a la lista de guías: solo tiene sentido para el admin */}
        {isAdmin && (
          <button
            type="button"
            onClick={onBack}
            className="btn btn-sm btn-ghost"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver
          </button>
        )}
      </div>
    );
  }

  const inputClass = "input input-bordered input-sm h-10 w-full rounded-xl";
  const boxInputClass =
    "w-full rounded-xl bg-white/95 px-3 py-2 text-sm font-medium text-slate-900 placeholder:text-slate-400 outline-none";

  const dayModalTours = dayModal ? (toursByDate[dayModal] ?? []) : [];

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-base-200/30">
      {/* Con un tour abierto el perfil se oculta (sigue montado, no pierde
          el mes ni lo que se estaba editando). */}
      <div className={openTourId ? "hidden" : "contents"}>
        {/* ─────────────────────────────────────────────────────────────────── */}
        {/* BARRA SUPERIOR CON BOTÓN VOLVER (solo admin)                        */}
        {/* ─────────────────────────────────────────────────────────────────── */}

        {isAdmin && (
          <header
            className={`flex shrink-0 items-center gap-3 border-b border-base-content/10 px-3 py-2.5 md:px-6 ${SURFACE}`}
          >
            <button
              type="button"
              onClick={onBack}
              aria-label="Volver a la lista de guías"
              className="group inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full border border-base-content/10 bg-base-200/60 px-2.5 text-sm font-bold transition hover:border-primary/30 hover:bg-primary/10 hover:text-primary active:scale-95 md:px-4"
            >
              <ArrowLeft className="h-5 w-5 transition-transform duration-200 group-hover:-translate-x-0.5" />
              <span className="hidden md:inline">Volver</span>
            </button>

            <div className="min-w-0 leading-tight">
              <p className="text-[10px] font-bold uppercase tracking-widest text-base-content/40">
                Perfil del guía
              </p>
              <p className="hidden truncate text-sm font-black tracking-tight md:block">
                {guide.name}
              </p>
            </div>
          </header>
        )}

        {/* ─────────────────────────────────────────────────────────────────── */}
        {/* ERROR                                                               */}
        {/* ─────────────────────────────────────────────────────────────────── */}

        {error && (
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-error/20 bg-error/5 px-4 py-2 text-sm text-error md:px-6">
            <span>{error}</span>

            <button
              type="button"
              onClick={() => setError(null)}
              className="btn btn-xs btn-ghost text-error"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* ─────────────────────────────────────────────────────────────────── */}
        {/* BODY                                                                */}
        {/* ─────────────────────────────────────────────────────────────────── */}

        <div className="flex min-h-0 flex-1 flex-col overflow-auto pb-6 pt-3 md:p-6">
          <div className="mx-auto flex w-full max-w-[1800px] flex-col gap-4">
            {/* ─────────────────────────────────────────────────────────────── */}
            {/* PERFIL + CAJAS NARANJAS                                         */}
            {/* ─────────────────────────────────────────────────────────────── */}

            <div className="grid grid-cols-1 gap-4 px-3 md:px-0 lg:grid-cols-3">
              <Card className="relative p-5 sm:p-6 lg:col-span-2">
                {/* Editar / Cancelar / Guardar: arriba a la derecha de la tarjeta */}
                <div className="absolute right-3 top-3 z-10 flex flex-col items-end gap-2 sm:right-4 sm:top-4">
                  <div className="flex items-center gap-2">
                    {!editing ? (
                      <button
                        type="button"
                        onClick={() => {
                          syncForm(guide);
                          setEditing(true);
                        }}
                        className="btn btn-sm btn-outline rounded-xl"
                      >
                        <Pencil className="h-4 w-4" />
                        <span className="hidden sm:inline">Editar</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={handleCancelEdit}
                          className="btn btn-sm btn-ghost rounded-xl"
                          disabled={saving}
                        >
                          <X className="h-4 w-4" />
                          <span className="hidden sm:inline">Cancelar</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleSaveProfile}
                          className="btn btn-sm btn-primary rounded-xl"
                          disabled={saving}
                        >
                          {saving ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Save className="h-4 w-4" />
                          )}
                          <span className="hidden sm:inline">Guardar</span>
                        </button>
                      </>
                    )}
                  </div>

                  <div className="hidden sm:block">
                    <RadioControl
                      quantity={guide.radio_quantity ?? 0}
                      saving={saving}
                      align="end"
                      onChange={(n) => void setRadios(n)}
                    />
                  </div>
                </div>

                <div
                  className={`flex flex-col items-center gap-5 text-center sm:flex-row sm:items-start sm:text-left ${
                    editing ? "sm:pr-48" : "sm:pr-28"
                  }`}
                >
                  {/* Foto de perfil; si no hay (o no carga), la inicial */}
                  <AvatarWithBadges
                    name={guide.name}
                    photoUrl={guide.avatar_url ?? null}
                    isAdminRole={guideRole === "admin"}
                    radios={guide.radio_quantity ?? 0}
                  />

                  <div className="flex w-full min-w-0 flex-1 flex-col items-center gap-3 sm:items-start">
                    {editing ? (
                      <input
                        type="text"
                        className={`${inputClass} text-lg font-black`}
                        value={form.name}
                        placeholder="Nombre"
                        onChange={(e) =>
                          setForm((c) => ({ ...c, name: e.target.value }))
                        }
                      />
                    ) : (
                      <h2 className="max-w-full truncate text-xl font-black tracking-tight sm:text-2xl">
                        {guide.name}
                      </h2>
                    )}

                    {/* Guía / Admin */}
                    <RoleSwitch
                      role={guideRole}
                      canEdit={isAdmin && !!guide.user_id}
                      saving={roleSaving}
                      onChange={changeRole}
                    />
                    {roleError && (
                      <p className="text-xs text-error">{roleError}</p>
                    )}

                    <div className="sm:hidden">
                      <RadioControl
                        quantity={guide.radio_quantity ?? 0}
                        saving={saving}
                        align="center"
                        onChange={(n) => void setRadios(n)}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-5 border-t border-base-content/10 pt-5">
                  {editing ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="flex flex-col gap-1">
                        <span className="text-xs font-medium text-base-content/60">
                          Email
                        </span>
                        <input
                          type="email"
                          className={inputClass}
                          value={form.email}
                          onChange={(e) =>
                            setForm((c) => ({ ...c, email: e.target.value }))
                          }
                        />
                      </label>

                      <label className="flex flex-col gap-1">
                        <span className="text-xs font-medium text-base-content/60">
                          Teléfono
                        </span>
                        <input
                          type="text"
                          className={inputClass}
                          value={form.phone}
                          onChange={(e) =>
                            setForm((c) => ({ ...c, phone: e.target.value }))
                          }
                        />
                      </label>

                      <label className="flex flex-col gap-1">
                        <span className="text-xs font-medium text-base-content/60">
                          Ciudad
                        </span>
                        <input
                          type="text"
                          className={inputClass}
                          value={form.city}
                          onChange={(e) =>
                            setForm((c) => ({ ...c, city: e.target.value }))
                          }
                        />
                      </label>

                      <label className="flex flex-col gap-1">
                        <span className="text-xs font-medium text-base-content/60">
                          Idiomas (separados por coma)
                        </span>
                        <input
                          type="text"
                          className={inputClass}
                          placeholder="Español, Inglés, Francés"
                          value={form.languages}
                          onChange={(e) =>
                            setForm((c) => ({
                              ...c,
                              languages: e.target.value,
                            }))
                          }
                        />
                      </label>
                    </div>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <InfoLine
                        icon={<Mail size={16} />}
                        tint="bg-sky-100 text-sky-600"
                        label="Email"
                      >
                        <span className="block truncate">
                          {guide.email || "—"}
                        </span>
                      </InfoLine>

                      <InfoLine
                        icon={<Phone size={16} />}
                        tint="bg-emerald-100 text-emerald-600"
                        label="Teléfono"
                      >
                        {guide.phone ? (
                          whatsappPhone ? (
                            <a
                              href={`https://wa.me/${whatsappPhone}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-2 transition-colors hover:text-success"
                            >
                              <WhatsAppIcon className="h-4 w-4 text-success" />
                              <span>{guide.phone}</span>
                            </a>
                          ) : (
                            guide.phone
                          )
                        ) : (
                          <span className="text-base-content/40">
                            Sin teléfono
                          </span>
                        )}
                      </InfoLine>

                      <InfoLine
                        icon={<MapPin size={16} />}
                        tint="bg-pink-100 text-pink-600"
                        label="Ciudad"
                      >
                        {guide.city || "—"}
                      </InfoLine>

                      <InfoLine
                        icon={
                          <span className="text-base leading-none">🌐</span>
                        }
                        tint="bg-violet-100 text-violet-600"
                        label="Idiomas"
                      >
                        {guide.languages?.length ? (
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {guide.languages.map((language) => (
                              <LanguageChip
                                key={language}
                                language={language}
                              />
                            ))}
                          </div>
                        ) : (
                          "—"
                        )}
                      </InfoLine>
                    </div>
                  )}
                </div>
              </Card>

              {/* Días fijos y Notas, en cajas naranjas con lápiz */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1">
                <OrangeBox
                  title="Días fijos"
                  icon={<CalendarCheck size={15} />}
                  editing={boxEditing === "fixed_days"}
                  saving={saving}
                  onEdit={() => startBoxEdit("fixed_days")}
                  onCancel={() => setBoxEditing(null)}
                  onSave={handleSaveBox}
                  editor={
                    <input
                      type="text"
                      autoFocus
                      className={boxInputClass}
                      placeholder="Lunes, Miércoles, Viernes"
                      value={boxDraft}
                      onChange={(e) => setBoxDraft(e.target.value)}
                    />
                  }
                >
                  {guide.fixed_days?.length ? (
                    <div className="flex flex-wrap gap-1.5">
                      {guide.fixed_days.map((day) => (
                        <span
                          key={day}
                          className="rounded-full bg-white/20 px-3 py-1 text-sm font-bold"
                        >
                          {day}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-sm opacity-80">Sin días fijos</span>
                  )}
                </OrangeBox>

                <OrangeBox
                  title="Notas"
                  icon={<StickyNote size={15} />}
                  editing={boxEditing === "notes"}
                  saving={saving}
                  onEdit={() => startBoxEdit("notes")}
                  onCancel={() => setBoxEditing(null)}
                  onSave={handleSaveBox}
                  editor={
                    <textarea
                      autoFocus
                      rows={4}
                      className={`${boxInputClass} resize-none`}
                      value={boxDraft}
                      onChange={(e) => setBoxDraft(e.target.value)}
                    />
                  }
                >
                  {guide.notes ? (
                    <p className="max-h-52 overflow-y-auto whitespace-pre-wrap break-words text-sm font-medium leading-relaxed">
                      {guide.notes}
                    </p>
                  ) : (
                    <span className="text-sm opacity-80">Sin notas</span>
                  )}
                </OrangeBox>
              </div>
            </div>

            {/* ─────────────────────────────────────────────────────────────── */}
            {/* AVAILABILITY                                                    */}
            {/* ─────────────────────────────────────────────────────────────── */}

            <section
              className={`border-y border-base-content/10 shadow-sm md:rounded-3xl md:border ${SURFACE}`}
            >
              {/* HEADER CALENDARIO */}
              <div className="flex flex-col gap-4 border-b border-base-content/10 px-4 py-4 md:px-5 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <CalendarIcon className="h-4 w-4 text-primary" />

                    <h2 className="font-semibold">
                      Gestión de Disponibilidad & Calendario
                    </h2>
                  </div>

                  <p className="mt-1 text-xs text-base-content/50">
                    Gestiona la disponibilidad de {guide.name}.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="stats stats-horizontal border border-base-content/10 bg-base-200/40 shadow-none">
                    <div className="stat px-3 py-2">
                      <div className="stat-title text-[10px]">Disponibles</div>

                      <div className="stat-value text-lg text-success">
                        {availabilityStats.available}
                      </div>
                    </div>

                    <div className="stat px-3 py-2">
                      <div className="stat-title text-[10px]">Bloqueados</div>

                      <div className="stat-value text-lg text-error">
                        {availabilityStats.blocked}
                      </div>
                    </div>

                    <div className="stat px-3 py-2">
                      <div className="stat-title text-[10px]">FULL</div>

                      <div className="stat-value text-lg text-primary">
                        {availabilityStats.full}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="btn btn-sm btn-primary rounded-xl"
                    onClick={() => setPickerMode("available")}
                  >
                    <CalendarPlus className="h-4 w-4" />
                    <span className="hidden sm:inline">
                      Añadir disponibilidad
                    </span>
                    <span className="sm:hidden">Añadir</span>
                  </button>

                  <button
                    type="button"
                    className="btn btn-sm btn-outline rounded-xl border-sky-300 text-sky-600 hover:border-sky-500 hover:bg-sky-500 hover:text-white"
                    onClick={() => setNotePickerOpen(true)}
                  >
                    <StickyNote className="h-4 w-4" />
                    <span className="hidden sm:inline">Añadir nota</span>
                    <span className="sm:hidden">Nota</span>
                  </button>

                  <button
                    type="button"
                    className="btn btn-sm btn-outline btn-error rounded-xl"
                    onClick={() => setPickerMode("blocked")}
                  >
                    <CalendarX className="h-4 w-4" />
                    <span className="hidden sm:inline">Bloquear fechas</span>
                    <span className="sm:hidden">Bloquear</span>
                  </button>
                </div>
              </div>

              {/* CALENDARIO */}
              <div className="p-2 md:p-5">
                {/* Navegación */}
                <div className="mb-4 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={goToPreviousMonth}
                    className="btn btn-sm btn-ghost btn-circle"
                    title="Mes anterior"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>

                  <div className="text-center">
                    <h3 className="text-base font-semibold">
                      {MESES[calendarDate.month]} {calendarDate.year}
                    </h3>

                    <p className="text-xs text-base-content/40">
                      Disponibilidad mensual
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={goToNextMonth}
                    className="btn btn-sm btn-ghost btn-circle"
                    title="Mes siguiente"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </div>

                {/* Métricas del mes */}
                <div className="mb-4 grid grid-cols-3 gap-2">
                  {[
                    {
                      label: "Tours del mes",
                      value: monthStats?.total,
                      cls: "text-primary",
                    },
                    {
                      label: "Como lead",
                      value: monthStats?.asLead,
                      cls: "text-violet-500",
                    },
                    {
                      label: "Como back-up",
                      value: monthStats?.asBackup,
                      cls: "text-sky-500",
                    },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="rounded-2xl border border-base-content/10 bg-base-200/40 px-3 py-2 text-center"
                    >
                      <div
                        className={`text-xl font-black tabular-nums ${stat.cls}`}
                      >
                        {stat.value ?? "—"}
                      </div>
                      <div className="text-[10px] uppercase tracking-wide text-base-content/50">
                        {stat.label}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Error */}
                {availabilityError && (
                  <div className="mb-4 flex items-center justify-between rounded-xl border border-error/20 bg-error/5 px-4 py-3 text-sm text-error">
                    <span>{availabilityError}</span>

                    <button
                      type="button"
                      onClick={() => void loadAvailability()}
                      className="btn btn-xs btn-ghost text-error"
                    >
                      Reintentar
                    </button>
                  </div>
                )}

                {/* Leyenda */}
                <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 px-1 text-xs text-base-content/60">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                    Disponible FULL
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-teal-500" />
                    AM / PM
                    <span className="md:hidden">(mitad de arriba / abajo)</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                    Bloqueado
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
                    Con nota
                  </div>

                  <div className="flex items-center gap-1.5 md:hidden">
                    <span className="h-1.5 w-4 rounded-full bg-indigo-600" />
                    Tour
                  </div>

                  <div className="hidden items-center gap-1.5 md:flex">
                    <span className="h-2.5 w-2.5 rounded-full bg-base-content/20" />
                    Sin marcar
                  </div>
                </div>

                {/* Grid */}
                <div className="relative overflow-hidden rounded-2xl border border-base-content/10">
                  {availabilityLoading && (
                    <div className="absolute inset-0 z-20 flex items-center justify-center bg-base-100/70 backdrop-blur-[2px]">
                      <div className="flex items-center gap-2 rounded-xl border border-base-content/10 bg-base-100 px-4 py-3 shadow-lg">
                        <Loader2 className="h-4 w-4 animate-spin text-primary" />
                        <span className="text-sm">
                          Cargando disponibilidad...
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Días de la semana */}
                  <div className="grid grid-cols-7 border-b border-base-content/10 bg-base-200/50">
                    {DIAS.map((day) => (
                      <div
                        key={day}
                        className="px-1 py-2 text-center text-[10px] font-semibold uppercase tracking-wide text-base-content/50 md:px-2 md:text-xs"
                      >
                        {day}
                      </div>
                    ))}
                  </div>

                  {/* Días */}
                  <div className="grid grid-cols-7">
                    {calendarDays.map((date) => {
                      const dateString = toDateString(date);
                      const isCurrentMonth =
                        date.getMonth() === calendarDate.month;
                      const isToday = dateString === today;
                      const isPast = dateString < today;

                      const item = availability[dateString];
                      const note = notes[dateString];
                      const dayTours = toursByDate[dateString] ?? [];
                      const hasEvents = dayTours.length > 0 || !!note;

                      // Escritorio: fondo suave. Móvil: franja de color (mitad de
                      // arriba = AM, mitad de abajo = PM, entera = FULL/bloqueado).
                      const desktopBg = !item
                        ? "md:bg-base-100"
                        : item.status === "blocked"
                          ? "md:bg-rose-500/10"
                          : item.shift === "FULL"
                            ? "md:bg-emerald-500/10"
                            : "md:bg-teal-500/10";

                      const overlayColor = !item
                        ? ""
                        : item.status === "blocked"
                          ? "bg-rose-500/30"
                          : item.shift === "FULL"
                            ? "bg-emerald-500/30"
                            : "bg-teal-500/30";

                      const overlayPos =
                        item && item.status !== "blocked"
                          ? item.shift === "AM"
                            ? "top-0 h-1/2"
                            : item.shift === "PM"
                              ? "bottom-0 h-1/2"
                              : "inset-y-0"
                          : "inset-y-0";

                      const accentClass = !item
                        ? "bg-base-content/10"
                        : item.status === "blocked"
                          ? "bg-rose-500"
                          : item.shift === "FULL"
                            ? "bg-emerald-500"
                            : "bg-teal-500";

                      // Móvil: solo los días con tours o nota abren el modal; los
                      // vacíos no reaccionan al toque (así se puede hacer scroll)
                      // y admiten pulsación larga para crear una nota.
                      const mobileOpens = isMobile && hasEvents;
                      const mobileLongPress = isMobile && !hasEvents;

                      return (
                        <div
                          key={dateString}
                          className={[
                            "group relative min-h-[62px] min-w-0 overflow-hidden border-b border-r border-base-content/10 p-1 transition-colors md:min-h-[110px] md:p-2",
                            desktopBg,
                            !isCurrentMonth ? "opacity-35" : "",
                            mobileOpens
                              ? "cursor-pointer active:brightness-95"
                              : isPast
                                ? "cursor-default"
                                : "md:hover:bg-base-200/30",
                            mobileLongPress ? "select-none" : "",
                          ].join(" ")}
                          title={
                            item
                              ? availabilityLabel(item)
                              : "Sin disponibilidad marcada"
                          }
                          onClick={
                            mobileOpens
                              ? () => setDayModal(dateString)
                              : undefined
                          }
                          onPointerDown={
                            mobileLongPress
                              ? () => startPress(dateString)
                              : undefined
                          }
                          onPointerUp={mobileLongPress ? clearPress : undefined}
                          onPointerLeave={
                            mobileLongPress ? clearPress : undefined
                          }
                          onPointerCancel={
                            mobileLongPress ? clearPress : undefined
                          }
                          onContextMenu={
                            mobileLongPress
                              ? (e) => e.preventDefault()
                              : undefined
                          }
                          style={
                            mobileLongPress
                              ? { WebkitTouchCallout: "none" }
                              : undefined
                          }
                          onMouseEnter={
                            note
                              ? (event) => showBubble(event, note)
                              : undefined
                          }
                          onMouseLeave={note ? hideBubble : undefined}
                        >
                          {/* Móvil: color de disponibilidad, sin texto */}
                          {item && (
                            <div
                              aria-hidden
                              className={`absolute inset-x-0 md:hidden ${overlayPos} ${overlayColor}`}
                            />
                          )}

                          <div className="relative z-10 flex items-start justify-between gap-1">
                            <span
                              className={[
                                "flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold md:text-xs md:font-medium",
                                isToday
                                  ? "ring-2 ring-primary ring-offset-1 ring-offset-base-100"
                                  : "",
                                !isCurrentMonth ? "text-base-content/40" : "",
                              ].join(" ")}
                            >
                              {date.getDate()}
                            </span>

                            {/* Móvil: el punto es solo para las notas */}
                            {note && (
                              <span
                                className="mr-0.5 mt-1 h-2 w-2 shrink-0 rounded-full bg-sky-500 md:hidden"
                                aria-label="Tiene nota"
                              />
                            )}

                            {/* Escritorio: añadir/editar nota + puntos de estado */}
                            <div className="mt-0.5 hidden items-center gap-1 md:flex">
                              {note && (
                                <span
                                  className="h-2 w-2 shrink-0 rounded-full bg-sky-500"
                                  aria-label="Tiene nota"
                                />
                              )}

                              {item && (
                                <span
                                  className={[
                                    "h-2 w-2 shrink-0 rounded-full",
                                    accentClass,
                                  ].join(" ")}
                                />
                              )}
                            </div>
                          </div>

                          {/* Móvil: una barra por tour (máx. 3) */}
                          {dayTours.length > 0 && (
                            <div className="absolute inset-x-1 bottom-1 z-10 flex flex-col gap-[3px] md:hidden">
                              {dayTours.slice(0, 3).map((t) => (
                                <span
                                  key={t.id}
                                  className="h-1.5 rounded-full bg-indigo-600"
                                />
                              ))}
                              {dayTours.length > 3 && (
                                <span className="text-center text-[8px] font-bold leading-none text-indigo-600">
                                  +{dayTours.length - 3}
                                </span>
                              )}
                            </div>
                          )}

                          {/* Escritorio: texto de disponibilidad y tarjetas */}
                          <div className="hidden md:block">
                            {item && (
                              <div className="mt-2">
                                <div
                                  className={[
                                    "rounded-md px-1.5 py-1 text-[10px] font-semibold leading-tight",
                                    item.status === "blocked"
                                      ? "text-rose-600 dark:text-rose-300"
                                      : item.shift === "FULL"
                                        ? "text-emerald-600 dark:text-emerald-300"
                                        : "text-teal-600 dark:text-teal-300",
                                  ].join(" ")}
                                >
                                  {item.status === "blocked"
                                    ? "BLOQUEADO"
                                    : item.shift === "FULL"
                                      ? "FULL"
                                      : item.shift}
                                </div>
                              </div>
                            )}

                            {dayTours.length > 0 && (
                              <div className="mt-1.5 flex flex-col gap-1">
                                {dayTours.map((t) => (
                                  <GuideTourCard
                                    key={t.id}
                                    tour={t}
                                    isPast={isPast}
                                    onSelect={() => setOpenTourId(t.id)}
                                  />
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Info inferior */}
                <div className="mt-4 flex items-start gap-2 rounded-2xl bg-base-200/50 px-3 py-3 text-xs text-base-content/50">
                  <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" />

                  <p>
                    Los días históricos permanecen visibles para consultar el
                    registro. Las nuevas disponibilidades y bloqueos se
                    gestionan mediante los botones superiores.
                    <span className="md:hidden">
                      {" "}
                      Toca un día con tours o notas para verlos; mantén pulsado
                      un día vacío para añadir una nota.
                    </span>
                  </p>
                </div>
              </div>
            </section>

            {/* ─────────────────────────────────────────────────────────────── */}
            {/* NOTAS DEL MES                                                   */}
            {/* ─────────────────────────────────────────────────────────────── */}

            <section
              className={`mx-3 rounded-3xl border border-base-content/10 shadow-sm md:mx-0 ${SURFACE}`}
            >
              <div className="flex items-center gap-2 border-b border-base-content/10 px-5 py-4">
                <StickyNote className="h-4 w-4 text-sky-500" />
                <h2 className="font-semibold">
                  Notas de {MESES[calendarDate.month]}
                </h2>

                {monthNotes.length > 0 && (
                  <span className="ml-auto rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700">
                    {monthNotes.length}
                  </span>
                )}
              </div>

              {monthNotes.length === 0 ? (
                <p className="p-5 text-center text-xs text-base-content/40">
                  Sin notas este mes.
                </p>
              ) : (
                <ul className="grid gap-2 p-4 md:grid-cols-2">
                  {monthNotes.map(([iso, text]) => {
                    const d = parseDateString(iso);

                    return (
                      <li key={iso}>
                        <button
                          type="button"
                          onClick={() => setNoteDay(iso)}
                          className="flex w-full overflow-hidden rounded-2xl border border-base-content/10 bg-base-200/30 text-left transition active:scale-[0.99] md:hover:border-sky-200"
                        >
                          <div className="flex w-16 shrink-0 flex-col items-center justify-center border-r border-base-content/10 bg-sky-50/70 py-2">
                            <span className="text-xl font-black leading-none text-sky-800">
                              {d.getDate()}
                            </span>
                            <span className="mt-0.5 text-[10px] font-bold uppercase text-sky-700">
                              {MESES[d.getMonth()].slice(0, 3)}
                            </span>
                          </div>

                          <p className="flex-1 whitespace-pre-wrap break-words px-3 py-2 text-sm text-base-content/80">
                            {text}
                          </p>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </div>

        {/* ─────────────────────────────────────────────────────────────────── */}
        {/* BURBUJA DE NOTA (solo escritorio)                                   */}
        {/* ─────────────────────────────────────────────────────────────────── */}

        <div
          aria-hidden
          style={{ left: bubble.x, top: bubble.y }}
          className={[
            "pointer-events-none fixed z-50 hidden -translate-x-1/2 -translate-y-full pb-2.5 md:block",
            "transition-all duration-200 ease-out",
            bubble.show ? "opacity-100 mt-0" : "opacity-0 mt-1.5",
          ].join(" ")}
        >
          <div className="relative max-w-[16rem] whitespace-pre-wrap break-words rounded-2xl border border-sky-200 bg-white px-3 py-2 text-xs leading-snug text-gray-700 shadow-xl">
            {bubble.text}
            <span className="absolute -bottom-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-b border-r border-sky-200 bg-white" />
          </div>
        </div>

        {/* ─────────────────────────────────────────────────────────────────── */}
        {/* MODAL DEL DÍA (solo móvil, a pantalla completa)                     */}
        {/* ─────────────────────────────────────────────────────────────────── */}

        {dayModal && (
          <DayEventsModal
            dateISO={dayModal}
            availability={availability[dayModal]}
            tours={dayModalTours}
            note={notes[dayModal]}
            isPast={dayModal < today}
            onClose={() => setDayModal(null)}
            onSelectTour={(tourId) => {
              // Se cierra el modal del día para que no quede una capa invisible
              // encima del perfil al volver del tour.
              setDayModal(null);
              setOpenTourId(tourId);
            }}
            onEditNote={() => setNoteDay(dayModal)}
          />
        )}

        {/* ─────────────────────────────────────────────────────────────────── */}
        {/* NOTA DEL DÍA                                                        */}
        {/* ─────────────────────────────────────────────────────────────────── */}

        {notePickerOpen && (
          <NoteDayPickerModal
            guideId={guideId}
            initialYear={calendarDate.year}
            initialMonth={calendarDate.month}
            onClose={() => setNotePickerOpen(false)}
            onPick={(date, existingText) => {
              setNotePickerOpen(false);
              if (existingText) {
                setNotes((current) => ({ ...current, [date]: existingText }));
              }
              setNoteDay(date);
            }}
          />
        )}

        {noteDay && (
          <DayNoteModal
            dateISO={noteDay}
            initialText={notes[noteDay] ?? ""}
            onSave={(text) => void saveNote(noteDay, text)}
            onDelete={() => void saveNote(noteDay, "")}
            onClose={() => setNoteDay(null)}
          />
        )}

        {/* ─────────────────────────────────────────────────────────────────── */}
        {/* PICKER                                                              */}
        {/* ─────────────────────────────────────────────────────────────────── */}

        {pickerMode && (
          <AvailabilityPickerModal
            guideId={guideId}
            mode={pickerMode}
            onClose={() => setPickerMode(null)}
            onSaved={() => {
              void loadAvailability();
            }}
          />
        )}
      </div>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* TOUR ABIERTO (EventPage)                                            */}
      {/* ─────────────────────────────────────────────────────────────────── */}

      {openTourId && (
        <div className="flex min-h-0 flex-1 flex-col">
          <TourEventView
            tourId={openTourId}
            onClose={() => {
              setOpenTourId(null);
              // El tour pudo cambiar (cancelado, guía quitado...): se recargan
              // las tarjetas del calendario.
              void loadTours();
            }}
          />
        </div>
      )}
    </div>
  );
}

export default GuideDetailView;