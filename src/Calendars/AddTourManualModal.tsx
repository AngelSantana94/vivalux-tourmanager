import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  ChevronDown,
  Minus,
  Plus,
  Search,
  UserRound,
  Building2,
  BriefcaseBusiness,
  MapPin,
  Hash,
  Tag,
  Clock3,
  Users,
  X,
  Languages,
  FileSpreadsheet,
  Compass,
  Utensils,
  Bus,
  Phone,
} from "lucide-react";
// ⚠️ AJUSTA ESTA RUTA si el modal no está en la misma carpeta que Services/.
import {
  supabase,
  createLeader,
  createOperator,
  createProvider,
  TOUR_PERIODS,
  periodLabel,
  isVisolumeProvider,
  VISOLUME_LANGUAGE,
  type TourPeriod,
} from "./Services/Supabase.adapter";
// ⚠️ AJUSTA ESTA RUTA si LanguageFlag no está en ./EventPage/ (en BoardWeek es la misma).
import LanguageFlag, {
  LANGUAGE_OPTIONS,
  hasLanguageFlag,
} from "./Events/LanguageFlag";

type Period = TourPeriod;

// Agenda (Sheet) donde se anota un tour de Bespoke.
type SheetChoice = "brujas" | "bruselas";

type RefItem = {
  id: string;
  name: string;
};

type TourLeaderItem = RefItem & {
  phone: string | null;
};

type FormState = {
  service_id: string;
  tour_type: string;
  date: string;
  pax: number;
  period: Period;

  tour_leader_id: string | null;
  tour_leader_name: string;
  tour_leader_phone: string;

  provider_id: string | null;
  provider_name: string;

  tour_operator_id: string | null;
  tour_operator_name: string;

  city: string;
  meeting_point: string;

  language: string;

  // Solo Bespoke: a qué agenda va el tour. Visolume y el resto no la usan.
  sheet: SheetChoice;

  // Solo Agenda Bruselas (columnas que Agenda Brujas no tiene).
  visita_o_tour: string;
  almuerzo: string;
  cena: string;
  transporte: string;
  contacto_transporte: string;

  status: string;
};

interface AddTourManualModalProps {
  open: boolean;
  onClose: () => void;
  onCreated?: () => void;
}

// ─── UTILIDADES ──────────────────────────────────────────────────────────────
function todayISO() {
  return new Date().toLocaleDateString("sv-SE");
}

// Normaliza para comparar nombres: sin tildes, sin mayúsculas, sin espacios
// sobrantes. Misma idea que `norm` en las edge functions, así la webapp y la
// importación reconocen los mismos nombres y no se duplican operadores/guías.
const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

function slug(value: string, maxLength: number) {
  return (
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "")
      .slice(0, maxLength)
      .toUpperCase() || "X"
  );
}

const GENERATED_ID_PREFIX = "TM-";

const DEFAULT_CITY = "Brugge";
const DEFAULT_MEETING_POINT = "Bargeplein"; // provisional, ver nota
const DEFAULT_LANGUAGE = "Español";

// Cada agenda con su nombre en pantalla y sus valores por defecto. Brujas se
// queda con los de siempre; Bruselas no tiene un punto de encuentro fijo.
const SHEET_OPTIONS: {
  value: SheetChoice;
  label: string;
  city: string;
  meeting: string;
}[] = [
  {
    value: "brujas",
    label: "Agenda Brujas",
    city: DEFAULT_CITY,
    meeting: DEFAULT_MEETING_POINT,
  },
  { value: "bruselas", label: "Agenda Bruselas", city: "Bruselas", meeting: "" },
];

const sheetDefaults = (sheet: SheetChoice) =>
  SHEET_OPTIONS.find((o) => o.value === sheet) ?? SHEET_OPTIONS[0];

// Solo Bespoke tiene dos agendas y por eso pregunta cuál.
const isBespoke = (providerName: string) => /bespoke/.test(norm(providerName));

const PERIOD_HINT: Record<Period, string> = {
  AM: "Mañana",
  PM: "Tarde",
  NT: "Sin hora",
  FULLDAY: "Día completo",
};

function generateServiceId(date: string, operator: string, leader: string) {
  return `${GENERATED_ID_PREFIX}${date.replace(/-/g, "")}-${slug(
    operator,
    8,
  )}-${slug(leader, 14)}`;
}

// ─── CLUB DE LOS 60 ──────────────────────────────────────────────────────────
// Misma regla que RULES["club60"] en parser.ts (import-tour-whatsapp). Si
// cambias una, cambia la otra.
//  · Genera SIEMPRE dos tours: C60-AAAAMMDD#1 y C60-AAAAMMDD#2.
//  · Tipo "Club de los 60"; operador Panavisión (si no se elige otro).
//  · Sin pax, sin hora y sin expediente. El periodo no se fuerza.
const CLUB60_RE = /club\s*(de\s*los\s*)?60/;
const CLUB60_TYPE = "Club de los 60";
const CLUB60_OPERATOR = "Panavisión";

const isClub60 = (tourType: string) => CLUB60_RE.test(norm(tourType));

function club60Ids(date: string): string[] {
  const ymd = date.replace(/-/g, "");
  return [1, 2].map((n) => `C60-${ymd}#${n}`);
}

// ─── SHEET DE CADA PROVEEDOR ─────────────────────────────────────────────────
// Proveedor (por nombre) → edge function que escribe en SU Sheet.
//
// Para añadir un proveedor con Sheet propio: crea su edge function y añade una
// línea aquí. Un proveedor que NO aparece en esta lista (por ejemplo uno nuevo
// creado para un tour express) NO tiene Sheet: el tour se guarda solo en la app.
const SHEET_SYNC_BY_PROVIDER: { match: RegExp; fn: string }[] = [
  { match: /visolum/, fn: "sync-google-sheets-visolume" },
  { match: /bespoke/, fn: "sync-google-sheets" },
  // { match: /nombre-del-proveedor/, fn: "sync-google-sheets-xxxx" },
];

function syncFunctionFor(providerName: string): string | null {
  const n = norm(providerName);
  if (!n) return null;
  return SHEET_SYNC_BY_PROVIDER.find((r) => r.match.test(n))?.fn ?? null;
}

// Pide a la edge function del proveedor que cree la fila en su Sheet.
// Devuelve null si todo fue bien o el motivo del fallo.
async function appendTourToSheet(
  fn: string,
  serviceIds: string[],
  sheet: SheetChoice | null,
): Promise<string | null> {
  const { data, error } = await supabase.functions.invoke(fn, {
    // `sheetSource` solo se envía para Bespoke (Brujas / Bruselas).
    body: {
      action: "append_tours",
      serviceIds,
      ...(sheet ? { sheetSource: sheet } : {}),
    },
  });

  if (error) {
    let message = error.message;
    try {
      const body = await (error as { context?: Response }).context?.json();
      if (body?.error) message = body.error;
    } catch {
      // sin detalle adicional
    }
    return message;
  }

  if (data?.failed?.length) {
    return data.failed[0]?.reason ?? "error desconocido";
  }
  if (data?.error) return String(data.error);

  return null;
}

// ─── RELACIONES PROVEEDOR → OPERADOR → GUÍA CORREO / TIPO DE TOUR ────────────
// No hay tablas de relación: se deducen de los tours que ya existen. Así, en
// cuanto se guarda un tour con un proveedor y un operador nuevos, esa relación
// ya queda registrada para la próxima vez.
type TourLink = {
  provider_id: string | null;
  tour_operator_id: string | null;
  tour_leader_id: string | null;
  tour_type: string | null;
};

// Supabase devuelve máx. 1000 filas por consulta, así que se pagina.
async function fetchTourLinks(): Promise<TourLink[]> {
  const rows: TourLink[] = [];

  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("tours")
      .select("provider_id, tour_operator_id, tour_leader_id, tour_type")
      .order("id")
      .range(from, from + 999);

    if (error) throw error;

    const page = (data ?? []) as TourLink[];
    rows.push(...page);
    if (page.length < 1000) break;
  }

  return rows;
}

function indexPairs(
  links: TourLink[],
  parent: "provider_id" | "tour_operator_id",
  child: "tour_operator_id" | "tour_leader_id",
): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();

  for (const link of links) {
    const p = link[parent];
    const c = link[child];
    if (!p || !c) continue;

    const set = out.get(p) ?? new Set<string>();
    set.add(c);
    out.set(p, set);
  }

  return out;
}

// owner (proveedor u operador) → tipo normalizado → ortografía → nº de usos
type TypeIndex = Map<string, Map<string, Map<string, number>>>;

function indexTourTypes(
  links: TourLink[],
  owner: "provider_id" | "tour_operator_id",
): TypeIndex {
  const out: TypeIndex = new Map();

  for (const link of links) {
    const ownerId = link[owner];
    const type = link.tour_type?.trim();
    if (!ownerId || !type) continue;

    const byType = out.get(ownerId) ?? new Map();
    const key = norm(type);
    const spellings = byType.get(key) ?? new Map<string, number>();
    spellings.set(type, (spellings.get(type) ?? 0) + 1);
    byType.set(key, spellings);
    out.set(ownerId, byType);
  }

  return out;
}

// Un único elemento por tipo (aunque esté escrito distinto), con la ortografía
// más usada. Se usa el propio texto como id: los tipos no tienen tabla.
function tourTypeItems(index: TypeIndex, ownerId: string): RefItem[] {
  const byType = index.get(ownerId);
  if (!byType) return [];

  const items: RefItem[] = [];

  for (const [key, spellings] of byType) {
    let best = "";
    let bestCount = -1;
    for (const [spelling, count] of spellings) {
      if (count > bestCount) {
        best = spelling;
        bestCount = count;
      }
    }
    items.push({ id: key, name: best });
  }

  return items.sort((a, b) => a.name.localeCompare(b.name));
}

// ─── CAMPO CON BÚSQUEDA / CREAR ──────────────────────────────────────────────
function SearchField({
  label,
  icon,
  value,
  placeholder,
  onChange,
  suggestions,
  onSelect,
  onCreate,
}: {
  label: string;
  icon: React.ReactNode;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  suggestions: RefItem[];
  onSelect: (item: RefItem) => void;
  onCreate: () => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const q = norm(value);

    if (!q) return suggestions;

    return suggestions.filter((item) => norm(item.name).includes(q));
  }, [suggestions, value]);

  useEffect(() => {
    function handleOutside(event: MouseEvent) {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutside);

    return () => {
      document.removeEventListener("mousedown", handleOutside);
    };
  }, []);

  return (
    <div ref={wrapperRef} className="relative">
      <label className="mb-1.5 flex items-center gap-2 text-xs font-bold text-base-content/60">
        {icon}
        {label}
      </label>

      <div className="relative">
        <input
          type="text"
          value={value}
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          className="input input-bordered w-full min-h-12 rounded-xl pr-10 bg-base-100"
        />

        <Search
          size={17}
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 opacity-35"
        />
      </div>

      {open && (
        <div className="absolute z-50 mt-1 w-full overflow-hidden rounded-xl border border-base-content/10 bg-base-100 shadow-xl">
          {filtered.length > 0 ? (
            <div className="max-h-56 overflow-y-auto">
              {filtered.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelect(item);
                    setOpen(false);
                  }}
                  className="flex min-h-11 w-full items-center px-4 text-left text-sm hover:bg-base-content/5"
                >
                  {item.name}
                </button>
              ))}
            </div>
          ) : null}

          {value.trim() && (
            <button
              type="button"
              onClick={() => {
                onCreate();
                setOpen(false);
              }}
              className="flex min-h-11 w-full items-center gap-2 border-t border-base-content/10 px-4 text-left text-sm font-semibold text-primary hover:bg-primary/5"
            >
              <Plus size={16} />
              Crear «{value.trim()}»
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function emptyForm(): FormState {
  return {
    service_id: "",
    tour_type: "",
    date: todayISO(),
    pax: 0,
    period: "NT",

    tour_leader_id: null,
    tour_leader_name: "",
    tour_leader_phone: "",

    provider_id: null,
    provider_name: "",

    tour_operator_id: null,
    tour_operator_name: "",

    city: DEFAULT_CITY,
    meeting_point: DEFAULT_MEETING_POINT,

    language: DEFAULT_LANGUAGE,
    sheet: "brujas",
    visita_o_tour: "",
    almuerzo: "",
    cena: "",
    transporte: "",
    contacto_transporte: "",

    status: "Pendiente",
  };
}

export default function AddTourManualModal({
  open,
  onClose,
  onCreated,
}: AddTourManualModalProps) {
  const [providers, setProviders] = useState<RefItem[]>([]);
  const [operators, setOperators] = useState<RefItem[]>([]);
  const [leaders, setLeaders] = useState<TourLeaderItem[]>([]);
  const [tourLinks, setTourLinks] = useState<TourLink[]>([]);

  const [loadingLists, setLoadingLists] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState<FormState>(emptyForm);

  useEffect(() => {
    if (!open) return;

    async function loadLists() {
      setLoadingLists(true);

      try {
        const [
          { data: providerData, error: providerError },
          { data: operatorData, error: operatorError },
          { data: leaderData, error: leaderError },
          links,
        ] = await Promise.all([
          supabase.from("providers").select("id, name").order("name"),

          supabase.from("tour_operators").select("id, name").order("name"),

          supabase.from("tour_leaders").select("id, name, phone").order("name"),

          fetchTourLinks(),
        ]);

        if (providerError) throw providerError;
        if (operatorError) throw operatorError;
        if (leaderError) throw leaderError;

        setProviders(providerData ?? []);
        setOperators(operatorData ?? []);
        setLeaders(leaderData ?? []);
        setTourLinks(links);
      } catch (error) {
        console.error("Error cargando datos del formulario:", error);
      } finally {
        setLoadingLists(false);
      }
    }

    loadLists();
  }, [open]);

  useEffect(() => {
    if (!open) return;

    setForm(emptyForm());
  }, [open]);

  // ── Índices de relaciones (se recalculan solo si cambian los tours) ───────
  const operatorsByProvider = useMemo(
    () => indexPairs(tourLinks, "provider_id", "tour_operator_id"),
    [tourLinks],
  );
  const leadersByOperator = useMemo(
    () => indexPairs(tourLinks, "tour_operator_id", "tour_leader_id"),
    [tourLinks],
  );
  const typesByProvider = useMemo(
    () => indexTourTypes(tourLinks, "provider_id"),
    [tourLinks],
  );
  const typesByOperator = useMemo(
    () => indexTourTypes(tourLinks, "tour_operator_id"),
    [tourLinks],
  );

  // Lo escrito se reconoce como existente aunque no se haya pulsado la opción
  // de la lista (mismo criterio que usa handleSave).
  const selectedProviderId = useMemo(
    () =>
      providers.find((p) => norm(p.name) === norm(form.provider_name))?.id ??
      null,
    [providers, form.provider_name],
  );

  const selectedOperatorId = useMemo(
    () =>
      operators.find((o) => norm(o.name) === norm(form.tour_operator_name))
        ?.id ?? null,
    [operators, form.tour_operator_name],
  );

  // Operadores que ya han trabajado con el proveedor elegido.
  const operatorOptions = useMemo(() => {
    const ids = selectedProviderId
      ? operatorsByProvider.get(selectedProviderId)
      : null;
    return ids ? operators.filter((o) => ids.has(o.id)) : [];
  }, [operators, operatorsByProvider, selectedProviderId]);

  // Guías correo que ya han trabajado con el operador elegido.
  const leaderOptions = useMemo(() => {
    const ids = selectedOperatorId
      ? leadersByOperator.get(selectedOperatorId)
      : null;
    return ids ? leaders.filter((l) => ids.has(l.id)) : [];
  }, [leaders, leadersByOperator, selectedOperatorId]);

  // Tipos de tour del operador; si el operador no tiene ninguno todavía,
  // los del proveedor. Sin proveedor ni operador conocidos no hay sugerencias
  // (el campo es opcional y se puede escribir uno nuevo).
  const tourTypeOptions = useMemo(() => {
    if (selectedOperatorId) {
      const items = tourTypeItems(typesByOperator, selectedOperatorId);
      if (items.length > 0) return items;
    }
    if (selectedProviderId) {
      return tourTypeItems(typesByProvider, selectedProviderId);
    }
    return [];
  }, [
    selectedOperatorId,
    selectedProviderId,
    typesByOperator,
    typesByProvider,
  ]);

  // Aviso bajo el campo Proveedor: qué pasará con el Sheet al guardar.
  const providerHint = useMemo(() => {
    const name = form.provider_name.trim();
    if (!name) return null;

    const isNew = !selectedProviderId;
    const hasSheet = syncFunctionFor(name) !== null;

    if (hasSheet && isBespoke(name)) {
      return `El tour se añadirá a ${sheetDefaults(form.sheet).label}.`;
    }

    if (hasSheet) {
      return "El tour se añadirá también al Sheet de este proveedor.";
    }

    return isNew
      ? "Proveedor nuevo: se creará al guardar. No tiene Sheet, el tour solo se guardará en la app."
      : "Este proveedor no tiene Sheet asociado: el tour solo se guardará en la app.";
  }, [form.provider_name, form.sheet, selectedProviderId]);

  const isClub60Tour = isClub60(form.tour_type);

  if (!open) return null;

  // Bespoke elige agenda; los demás proveedores no.
  const choosesSheet = isBespoke(form.provider_name);
  const isBruselas = choosesSheet && form.sheet === "bruselas";

  // Visolume: idioma siempre Español y no editable (la BD también lo fuerza).
  const languageLocked = isVisolumeProvider(form.provider_name);
  const languageValue = languageLocked ? VISOLUME_LANGUAGE : form.language;

  // Al cambiar de agenda, ciudad y punto de encuentro pasan a los valores por
  // defecto de la nueva agenda, pero solo si seguían con los de la anterior
  // (lo que la admin ya haya escrito a mano no se toca).
  function changeSheet(next: SheetChoice) {
    setForm((current) => {
      const prev = sheetDefaults(current.sheet);
      const nx = sheetDefaults(next);

      return {
        ...current,
        sheet: next,
        city: current.city.trim() === prev.city ? nx.city : current.city,
        meeting_point:
          current.meeting_point.trim() === prev.meeting
            ? nx.meeting
            : current.meeting_point,
      };
    });
  }

  // ─── BUSCAR O CREAR (vía RPC de Directorio) ────────────────────────────────
  // Las tablas de referencia no tienen política de INSERT: se crean con las
  // RPC admin_add_* (SECURITY DEFINER, comprueban is_admin() y duplicados/alias
  // en el servidor). Si el nombre ya existe en la lista cargada se reutiliza
  // su id sin llamar a la RPC.

  async function findOrCreateProvider(name: string) {
    const cleanName = name.trim();

    if (!cleanName) return null;

    const existing = providers.find(
      (item) => norm(item.name) === norm(cleanName),
    );

    if (existing) return existing.id;

    let id: string;
    try {
      id = await createProvider(cleanName);
    } catch (error) {
      throw new Error(
        `Error creando proveedor: ${error instanceof Error ? error.message : "desconocido"}`,
      );
    }

    setProviders((current) =>
      [...current, { id, name: cleanName }].sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    );

    return id;
  }

  // Un operador nuevo queda vinculado al proveedor elegido (como en Directorio).
  async function findOrCreateOperator(name: string, providerId: string | null) {
    const cleanName = name.trim();

    if (!cleanName) return null;

    const existing = operators.find(
      (item) => norm(item.name) === norm(cleanName),
    );

    if (existing) return existing.id;

    let id: string;
    try {
      id = await createOperator(cleanName, providerId);
    } catch (error) {
      throw new Error(
        `Error creando operador: ${error instanceof Error ? error.message : "desconocido"}`,
      );
    }

    setOperators((current) =>
      [...current, { id, name: cleanName }].sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    );

    return id;
  }

  // Un guía correo nuevo queda vinculado al operador elegido (como en Directorio).
  async function findOrCreateLeader(
    name: string,
    phone: string,
    operatorId: string | null,
  ) {
    const cleanName = name.trim();

    if (!cleanName) {
      return {
        id: null,
        phone: phone.trim() || null,
      };
    }

    const existing = leaders.find(
      (item) => norm(item.name) === norm(cleanName),
    );

    if (existing) {
      return {
        id: existing.id,
        phone: phone.trim() || existing.phone || null,
      };
    }

    const cleanPhone = phone.trim();

    let id: string;
    try {
      id = await createLeader(cleanName, cleanPhone, operatorId);
    } catch (error) {
      throw new Error(
        `Error creando tour leader: ${error instanceof Error ? error.message : "desconocido"}`,
      );
    }

    setLeaders((current) =>
      [...current, { id, name: cleanName, phone: cleanPhone || null }].sort(
        (a, b) => a.name.localeCompare(b.name),
      ),
    );

    return {
      id,
      phone: cleanPhone || null,
    };
  }

  function selectLeader(item: RefItem) {
    const leader = leaders.find((l) => l.id === item.id);

    setForm((current) => ({
      ...current,
      tour_leader_id: item.id,
      tour_leader_name: item.name,
      tour_leader_phone: leader?.phone ?? "",
    }));
  }

  async function handleSave() {
    if (saving) return;

    setSaving(true);

    try {
      const providerName = form.provider_name.trim();

      // Qué Sheet le toca a este proveedor (null = no tiene: solo en la app).
      const syncFn = syncFunctionFor(providerName);

      // Agenda de destino (solo Bespoke; el resto no tiene dos).
      const sheet: SheetChoice | null = isBespoke(providerName)
        ? form.sheet
        : null;
      const defaults = sheetDefaults(sheet ?? "brujas");

      const providerId = await findOrCreateProvider(providerName);

      const club60 = isClub60(form.tour_type);

      // Club de los 60: operador Panavisión si no se ha elegido otro.
      const operatorId = await findOrCreateOperator(
        form.tour_operator_name.trim() || (club60 ? CLUB60_OPERATOR : ""),
        providerId,
      );

      const leader = await findOrCreateLeader(
        form.tour_leader_name,
        form.tour_leader_phone,
        operatorId,
      );

      /*
       * Si el usuario deja vacío el ID:
       *
       * TM-YYYYMMDD-OPERADOR-GUIA
       *
       * exactamente igual que el generador utilizado en la importación.
       */
      let serviceIds: string[];

      if (club60) {
        // Club de los 60: SIEMPRE dos tours con IDs fijos, como la
        // importación. Si alguno ya existe, solo se crea el que falte.
        const wanted = club60Ids(form.date);

        const { data: existing, error: existingError } = await supabase
          .from("tours")
          .select("service_id")
          .in("service_id", wanted);

        if (existingError) {
          throw new Error(
            `No se pudo comprobar el Club de los 60: ${existingError.message}`,
          );
        }

        const taken = new Set((existing ?? []).map((r) => r.service_id));
        serviceIds = wanted.filter((id) => !taken.has(id));

        if (serviceIds.length === 0) {
          throw new Error(
            `El Club de los 60 de esa fecha ya existe (${wanted.join(" y ")}).`,
          );
        }
      } else {
        serviceIds = [
          form.service_id.trim() ||
            generateServiceId(
              form.date,
              form.tour_operator_name,
              form.tour_leader_name,
            ),
        ];
      }

      const rows = serviceIds.map((serviceId) => ({
        service_id: serviceId,
        tour_type: club60 ? CLUB60_TYPE : form.tour_type.trim() || null,

        date: form.date,

        // El sistema manual ya no trabaja con una hora concreta.
        start_time: null,
        end_time: null,

        // AM / PM / NT / FULLDAY
        period: form.period,

        // Visolume siempre Español (la BD también lo fuerza con un trigger).
        language: isVisolumeProvider(providerName)
          ? VISOLUME_LANGUAGE
          : form.language.trim() || DEFAULT_LANGUAGE,

        // Solo Bespoke: "brujas" | "bruselas". El resto, null.
        sheet_source: sheet,

        // Columnas que solo existen en Agenda Bruselas.
        ...(sheet === "bruselas"
          ? {
              visita_o_tour: form.visita_o_tour.trim() || null,
              almuerzo: form.almuerzo.trim() || null,
              cena: form.cena.trim() || null,
              transporte: form.transporte.trim() || null,
              contacto_transporte: form.contacto_transporte.trim() || null,
            }
          : {}),

        // Club de los 60: sin pax (igual que la importación).
        pax: club60 ? null : Math.max(0, Number(form.pax) || 0),

        tour_leader_id: leader.id,
        tour_leader_phone: leader.phone,

        provider_id: providerId,
        tour_operator_id: operatorId,

        city: form.city.trim() || defaults.city,
        meeting_point: form.meeting_point.trim() || defaults.meeting || null,

        status: form.status,

        guide_lead_id: null,
        backup_1_id: null,
        backup_2_id: null,
      }));

      const { error } = await supabase.from("tours").insert(rows);

      if (error) {
        // 23505 = ID de servicio repetido (el ID es único entre todas las agendas)
        if (error.code === "23505") {
          throw new Error(
            "Ya existe un tour con ese ID de servicio. Cámbialo o déjalo vacío para que se genere uno.",
          );
        }
        throw new Error(`Error creando el tour: ${error.message}`);
      }

      // Solo si el proveedor tiene Sheet. Los demás quedan únicamente en la app.
      if (syncFn) {
        const sheetProblem = await appendTourToSheet(
          syncFn,
          serviceIds,
          sheet,
        );

        if (sheetProblem) {
          alert(
            "El tour se creó, pero no se pudo añadir al Sheet: " + sheetProblem,
          );
        }
      }

      onCreated?.();
      onClose();
    } catch (error) {
      console.error(error);

      alert(
        error instanceof Error ? error.message : "No se pudo crear el tour.",
      );
    } finally {
      setSaving(false);
    }
  }

  function changePax(delta: number) {
    setForm((current) => ({
      ...current,
      pax: Math.max(0, current.pax + delta),
    }));
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-3 sm:p-5">
      <div className="flex max-h-[95vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-base-100 shadow-2xl">
        {/* HEADER */}
        <div className="flex shrink-0 items-center justify-between border-b border-base-content/10 px-4 py-4 sm:px-6">
          <div>
            <h2 className="text-lg font-extrabold sm:text-xl">Añadir tour</h2>
            <p className="mt-0.5 text-xs text-base-content/45">
              Crear un tour manualmente
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="btn btn-ghost btn-circle btn-sm"
            disabled={saving}
          >
            <X size={19} />
          </button>
        </div>

        {/* CONTENT */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="grid grid-cols-1 gap-5 p-4 sm:p-6 lg:grid-cols-2">
            {/* PROVEEDOR */}
            <div>
              <SearchField
                label="Proveedor"
                icon={<Building2 size={14} />}
                value={form.provider_name}
                placeholder="Buscar o crear proveedor"
                suggestions={providers}
                // Al cambiar de proveedor, operador y guía correo dejan de
                // tener por qué pertenecerle: se vacían.
                onChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    provider_name: value,
                    provider_id: null,
                    tour_operator_name: "",
                    tour_operator_id: null,
                    tour_leader_name: "",
                    tour_leader_id: null,
                    tour_leader_phone: "",
                  }))
                }
                onSelect={(item) =>
                  setForm((current) => ({
                    ...current,
                    provider_id: item.id,
                    provider_name: item.name,
                    tour_operator_name: "",
                    tour_operator_id: null,
                    tour_leader_name: "",
                    tour_leader_id: null,
                    tour_leader_phone: "",
                  }))
                }
                onCreate={() => {
                  setForm((current) => ({
                    ...current,
                    provider_id: null,
                  }));
                }}
              />

              {providerHint && (
                <p className="mt-1.5 text-[11px] text-base-content/50">
                  {providerHint}
                </p>
              )}
            </div>

            {/* OPERADOR */}
            <div>
              <SearchField
                label="Operador"
                icon={<BriefcaseBusiness size={14} />}
                value={form.tour_operator_name}
                placeholder="Buscar o crear operador"
                suggestions={operatorOptions}
                // Al cambiar de operador se vacía el guía correo.
                onChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    tour_operator_name: value,
                    tour_operator_id: null,
                    tour_leader_name: "",
                    tour_leader_id: null,
                    tour_leader_phone: "",
                  }))
                }
                onSelect={(item) =>
                  setForm((current) => ({
                    ...current,
                    tour_operator_id: item.id,
                    tour_operator_name: item.name,
                    tour_leader_name: "",
                    tour_leader_id: null,
                    tour_leader_phone: "",
                  }))
                }
                onCreate={() => {
                  setForm((current) => ({
                    ...current,
                    tour_operator_id: null,
                  }));
                }}
              />
            </div>

            {/* AGENDA (solo Bespoke) */}
            {choosesSheet && (
              <div className="lg:col-span-2">
                <label className="mb-2 flex items-center gap-2 text-xs font-bold text-base-content/60">
                  <FileSpreadsheet size={14} />
                  Agenda donde se anota el tour
                </label>

                <div className="grid grid-cols-2 gap-2">
                  {SHEET_OPTIONS.map((option) => (
                    <label
                      key={option.value}
                      className={`flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 transition ${
                        form.sheet === option.value
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-base-content/10 hover:bg-base-content/5"
                      }`}
                    >
                      <input
                        type="radio"
                        name="tour-sheet"
                        value={option.value}
                        checked={form.sheet === option.value}
                        onChange={() => changeSheet(option.value)}
                        className="radio radio-primary radio-sm"
                      />
                      <span className="font-bold">{option.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* ID TOUR */}
            <div>
              <label className="mb-1.5 flex items-center gap-2 text-xs font-bold text-base-content/60">
                <Hash size={14} />
                ID Tour
              </label>

              <input
                type="text"
                value={form.service_id}
                onChange={(e) =>
                  setForm((current) => ({
                    ...current,
                    service_id: e.target.value,
                  }))
                }
                placeholder="Se genera automáticamente si queda vacío"
                disabled={isClub60Tour}
                className="input input-bordered w-full min-h-12 rounded-xl bg-base-100"
              />

              <p className="mt-1.5 text-[11px] text-base-content/40">
                {isClub60Tour
                  ? `Club de los 60: IDs automáticos ${club60Ids(form.date).join(" y ")}`
                  : "Formato automático: TM-YYYYMMDD-operador-guía"}
              </p>
            </div>

            {/* TIPO TOUR (opcional) */}
            <div>
              <SearchField
                label="Tipo de tour (opcional)"
                icon={<Tag size={14} />}
                value={form.tour_type}
                placeholder="Buscar, crear o dejar vacío"
                suggestions={tourTypeOptions}
                onChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    tour_type: value,
                  }))
                }
                onSelect={(item) =>
                  setForm((current) => ({
                    ...current,
                    tour_type: item.name,
                  }))
                }
                // El tipo es texto libre: «Crear» simplemente conserva lo escrito.
                onCreate={() => {}}
              />

              {isClub60Tour && (
                <p className="mt-1.5 text-[11px] text-base-content/50">
                  Club de los 60: se crearán 2 tours sin pax (como en la
                  importación). Operador {CLUB60_OPERATOR} si no eliges otro.
                </p>
              )}
            </div>

            {/* PAX */}
            <div>
              <label className="mb-1.5 flex items-center gap-2 text-xs font-bold text-base-content/60">
                <Users size={14} />
                Pax
                {isClub60Tour && (
                  <span className="font-normal text-base-content/40">
                    (no se aplica en Club de los 60)
                  </span>
                )}
              </label>

              <div className="flex min-h-12 items-center rounded-xl border border-base-content/15 bg-base-100">
                <button
                  type="button"
                  onClick={() => changePax(-1)}
                  className="btn btn-ghost btn-square btn-sm ml-1"
                  disabled={form.pax <= 0}
                  aria-label="Restar pax"
                >
                  <Minus size={17} />
                </button>

                <input
                  type="number"
                  min={0}
                  value={form.pax}
                  onChange={(e) =>
                    setForm((current) => ({
                      ...current,
                      pax: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full min-w-0 bg-transparent text-center text-base font-bold outline-none"
                />

                <button
                  type="button"
                  onClick={() => changePax(1)}
                  className="btn btn-ghost btn-square btn-sm mr-1"
                  aria-label="Añadir pax"
                >
                  <Plus size={17} />
                </button>
              </div>

              <div className="mt-2 flex flex-wrap gap-1.5">
                {[10, 20, 30, 40].map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() =>
                      setForm((current) => ({
                        ...current,
                        pax: value,
                      }))
                    }
                    className={`btn btn-xs rounded-lg ${
                      form.pax === value
                        ? "btn-primary"
                        : "btn-ghost border border-base-content/10"
                    }`}
                  >
                    {value}
                  </button>
                ))}
              </div>
            </div>

            {/* FECHA */}
            <div>
              <label className="mb-1.5 flex items-center gap-2 text-xs font-bold text-base-content/60">
                <CalendarDays size={14} />
                Fecha
              </label>

              <input
                type="date"
                value={form.date}
                onChange={(e) =>
                  setForm((current) => ({
                    ...current,
                    date: e.target.value,
                  }))
                }
                className="input input-bordered w-full min-h-12 rounded-xl bg-base-100"
              />
            </div>

            {/* FRANJA */}
            <div className="lg:col-span-2">
              <label className="mb-2 flex items-center gap-2 text-xs font-bold text-base-content/60">
                <Clock3 size={14} />
                Franja horaria
              </label>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {TOUR_PERIODS.map((period) => (
                  <label
                    key={period}
                    className={`flex min-h-14 cursor-pointer items-center gap-2 rounded-xl border px-3 transition ${
                      form.period === period
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-base-content/10 hover:bg-base-content/5"
                    }`}
                  >
                    <input
                      type="radio"
                      name="tour-period"
                      value={period}
                      checked={form.period === period}
                      onChange={() =>
                        setForm((current) => ({
                          ...current,
                          period,
                        }))
                      }
                      className="radio radio-primary radio-sm"
                    />

                    <span className="flex min-w-0 flex-col leading-tight">
                      <span className="font-bold">{periodLabel(period)}</span>
                      <span className="text-[10px] opacity-50">
                        {PERIOD_HINT[period]}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {/* TOUR LEADER */}
            <div className="lg:col-span-2">
              <SearchField
                label="Tour Leader"
                icon={<UserRound size={14} />}
                value={form.tour_leader_name}
                placeholder="Buscar o crear tour leader"
                suggestions={leaderOptions}
                onChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    tour_leader_name: value,
                    tour_leader_id: null,
                    tour_leader_phone: "",
                  }))
                }
                onSelect={selectLeader}
                onCreate={() => {
                  setForm((current) => ({
                    ...current,
                    tour_leader_id: null,
                  }));
                }}
              />

              <div className="mt-2">
                <input
                  type="text"
                  value={form.tour_leader_phone}
                  onChange={(e) =>
                    setForm((current) => ({
                      ...current,
                      tour_leader_phone: e.target.value,
                    }))
                  }
                  placeholder="Teléfono"
                  className="input input-bordered w-full min-h-11 rounded-xl bg-base-100"
                />
              </div>
            </div>

            {/* CIUDAD */}
            <div>
              <label className="mb-1.5 flex items-center gap-2 text-xs font-bold text-base-content/60">
                <MapPin size={14} />
                Ciudad
              </label>

              <input
                type="text"
                value={form.city}
                onChange={(e) =>
                  setForm((current) => ({
                    ...current,
                    city: e.target.value,
                  }))
                }
                placeholder="Ciudad"
                className="input input-bordered w-full min-h-12 rounded-xl bg-base-100"
              />
            </div>

            {/* PUNTO DE ENCUENTRO */}
            <div>
              <label className="mb-1.5 flex items-center gap-2 text-xs font-bold text-base-content/60">
                <MapPin size={14} />
                Punto de encuentro
              </label>

              <input
                type="text"
                value={form.meeting_point}
                onChange={(e) =>
                  setForm((current) => ({
                    ...current,
                    meeting_point: e.target.value,
                  }))
                }
                placeholder="Punto de encuentro"
                className="input input-bordered w-full min-h-12 rounded-xl bg-base-100"
              />
            </div>

            {/* IDIOMA */}
            <div>
              <label className="mb-1.5 flex items-center gap-2 text-xs font-bold text-base-content/60">
                <Languages size={14} />
                Idioma del tour
                {hasLanguageFlag(languageValue) && (
                  <span className="ml-1 inline-flex h-3.5 w-3.5 shrink-0 overflow-hidden rounded-full">
                    <LanguageFlag
                      language={languageValue}
                      className="h-full w-full"
                      cover
                      max={1}
                    />
                  </span>
                )}
              </label>

              <select
                value={languageValue}
                disabled={languageLocked}
                onChange={(e) =>
                  setForm((current) => ({
                    ...current,
                    language: e.target.value,
                  }))
                }
                className="select select-bordered w-full min-h-12 rounded-xl bg-base-100"
              >
                {LANGUAGE_OPTIONS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>

              {languageLocked && (
                <p className="mt-1.5 text-[11px] text-base-content/50">
                  Los tours de Visolume son siempre en español.
                </p>
              )}
            </div>

            {/* ESTADO */}
            <div>
              <label className="mb-1.5 flex items-center gap-2 text-xs font-bold text-base-content/60">
                <ChevronDown size={14} />
                Estado
              </label>

              <select
                value={form.status}
                onChange={(e) =>
                  setForm((current) => ({
                    ...current,
                    status: e.target.value,
                  }))
                }
                className="select select-bordered w-full min-h-12 rounded-xl bg-base-100"
              >
                <option value="Pendiente">Pendiente</option>
                <option value="Confirmado">Confirmado</option>
                <option value="Cancelado">Cancelado</option>
                <option value="Finalizado">Finalizado</option>
              </select>
            </div>

            {/* COLUMNAS EXCLUSIVAS DE AGENDA BRUSELAS */}
            {isBruselas && (
              <>
                <div className="lg:col-span-2">
                  <p className="border-t border-base-content/10 pt-4 text-xs font-bold uppercase tracking-wide text-base-content/45">
                    Datos de Agenda Bruselas
                  </p>
                </div>

                <div className="lg:col-span-2">
                  <label className="mb-1.5 flex items-center gap-2 text-xs font-bold text-base-content/60">
                    <Compass size={14} />
                    Visita o tour
                  </label>
                  <textarea
                    rows={2}
                    value={form.visita_o_tour}
                    onChange={(e) =>
                      setForm((current) => ({
                        ...current,
                        visita_o_tour: e.target.value,
                      }))
                    }
                    placeholder="Ej.: Visita panorámica de Bruselas"
                    className="textarea textarea-bordered w-full rounded-xl bg-base-100"
                  />
                </div>

                <div>
                  <label className="mb-1.5 flex items-center gap-2 text-xs font-bold text-base-content/60">
                    <Utensils size={14} />
                    Almuerzo
                  </label>
                  <input
                    type="text"
                    value={form.almuerzo}
                    onChange={(e) =>
                      setForm((current) => ({
                        ...current,
                        almuerzo: e.target.value,
                      }))
                    }
                    placeholder="Restaurante / hora"
                    className="input input-bordered w-full min-h-12 rounded-xl bg-base-100"
                  />
                </div>

                <div>
                  <label className="mb-1.5 flex items-center gap-2 text-xs font-bold text-base-content/60">
                    <Utensils size={14} />
                    Cena
                  </label>
                  <input
                    type="text"
                    value={form.cena}
                    onChange={(e) =>
                      setForm((current) => ({
                        ...current,
                        cena: e.target.value,
                      }))
                    }
                    placeholder="Restaurante / hora"
                    className="input input-bordered w-full min-h-12 rounded-xl bg-base-100"
                  />
                </div>

                <div>
                  <label className="mb-1.5 flex items-center gap-2 text-xs font-bold text-base-content/60">
                    <Bus size={14} />
                    Transporte
                  </label>
                  <input
                    type="text"
                    value={form.transporte}
                    onChange={(e) =>
                      setForm((current) => ({
                        ...current,
                        transporte: e.target.value,
                      }))
                    }
                    placeholder="Empresa / conductor"
                    className="input input-bordered w-full min-h-12 rounded-xl bg-base-100"
                  />
                </div>

                <div>
                  <label className="mb-1.5 flex items-center gap-2 text-xs font-bold text-base-content/60">
                    <Phone size={14} />
                    Contacto transporte
                  </label>
                  <input
                    type="text"
                    value={form.contacto_transporte}
                    onChange={(e) =>
                      setForm((current) => ({
                        ...current,
                        contacto_transporte: e.target.value,
                      }))
                    }
                    placeholder="Teléfono"
                    className="input input-bordered w-full min-h-12 rounded-xl bg-base-100"
                  />
                </div>
              </>
            )}
          </div>
        </div>

        {/* FOOTER */}
        <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-base-content/10 bg-base-100 px-4 py-4 sm:flex-row sm:justify-end sm:px-6">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="btn btn-ghost w-full rounded-xl sm:w-auto"
          >
            Cancelar
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving || loadingLists}
            className="btn btn-primary w-full rounded-xl sm:w-auto"
          >
            {saving ? (
              <>
                <span className="loading loading-spinner loading-sm" />
                Guardando...
              </>
            ) : isClub60Tour ? (
              "Crear los 2 tours"
            ) : (
              "Crear tour"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}