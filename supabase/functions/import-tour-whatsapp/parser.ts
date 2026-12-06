// ═══════════════════════════════════════════════════════════════════════════
// Parser del WhatsApp de Visolume. Lógica pura, sin IA, sin red ni BD.
//
// Formato esperado (el que le llega a la admin):
//     OCTUBRE 🍁                      ← cabecera (informativa)
//     01/10                           ← fecha dd/mm  → abre un bloque de día
//     🔹 Brujas V.E. – SPT            ← 🔹 = un tour
//     • 33 pax                        ← detalles del/los tour(s) de arriba
//     • Expediente: 429139
//     • TL: Domingo Martínez
//     ⸻                               ← separador (se ignora)
//
// Reglas:
//  · Varios 🔹 seguidos sin detalles entre medias comparten el bloque de
//    detalles (mismo expediente y TL). Los pax, la hora y las notas sueltas
//    se asignan solo al PRIMER tour del bloque.
//  · Club de los 60 genera SIEMPRE dos tours: C60-AAAAMMDD#1 y #2.
//  · El periodo solo se rellena si el mensaje (o la regla del tipo) lo dice;
//    en Club de los 60 nunca se fuerza.
//  · Lo que no encaja en ningún patrón va a Notas, tal cual, sin interpretar.
//  · ID: "<expediente>-1" siempre (regla provisional hasta hablar con la admin).
//
// Las equivalencias (RULES / KNOWN_OPERATORS) salen del Excel de Octubre 2026.
// Para añadir un tipo nuevo, basta con añadir una regla aquí.
// ═══════════════════════════════════════════════════════════════════════════
import { norm, slug } from "../_shared/sheet-core.ts";

export type Period = "AM" | "PM";

export interface WaTour {
  date: string; // YYYY-MM-DD
  rawTitle: string;
  tour_type: string;
  operator: string | null;
  city: string;
  meeting_point: string;
  period: Period | null;
  pax: number | null;
  expediente: string | null;
  leader: string | null;
  arrival: string | null; // "HH:MM"
  notes: string[];
  club60: boolean;
  c60Index: number | null;
  assumptions: string[]; // valores puestos por defecto (se muestran en la vista previa)
}

export interface WaParseResult {
  tours: WaTour[];
  ignored: string[]; // líneas que no pertenecían a ningún tour
  headerMonth: string | null;
}

// ─── Equivalencias ──────────────────────────────────────────────────────────
export const KNOWN_OPERATORS: Record<string, string> = {
  "spt": "SPT",
  "rutas mochileras": "Rutas Mochileras",
  "panavision": "Panavisión",
  "club 60": "Panavisión",
  "club de los 60": "Panavisión",
  "destino 1": "Destino 1",
};

interface Rule {
  name: string;
  test: (title: string) => boolean; // título normalizado (norm)
  tour_type: string;
  operator?: string;
  city?: string;
  meeting?: string;
  period?: Period; // periodo por defecto del tipo
  club60?: boolean;
}

const RULES: Rule[] = [
  {
    name: "club60",
    test: (t) => /club\s*(de\s*los\s*)?60/.test(t),
    tour_type: "Club de los 60",
    operator: "Panavisión",
    meeting: "Bargeplein",
    club60: true,
  },
  {
    name: "nocturna",
    test: (t) => /nocturn/.test(t),
    tour_type: "Nocturna",
    operator: "SPT",
    meeting: "Malpertuus II",
    period: "PM",
  },
  {
    name: "mochileras",
    test: (t) => /mochilera/.test(t),
    tour_type: "Rutas Mochileras",
    operator: "Rutas Mochileras",
    meeting: "Bargeplein",
  },
  {
    name: "destino1",
    test: (t) => /(^|[^a-z0-9])d1([^a-z0-9]|$)|destino\s*1/.test(t),
    tour_type: "Destino1",
    operator: "Destino 1",
    city: "Gante - Brujas",
    meeting: "Gante",
    period: "AM",
  },
  {
    name: "brx-brujas",
    test: (t) => /portugu|brasile/.test(t),
    tour_type: "Brx+Brujas",
    operator: "SPT",
    meeting: "Bargeplein",
    period: "PM",
  },
  {
    name: "fullday",
    test: (t) => /gante/.test(t),
    tour_type: "Fullday",
    operator: "SPT",
    city: "Gante + Brujas",
    meeting: "Gante",
    period: "AM",
  },
  {
    name: "vuelta-europa",
    test: (t) => /(^|[^a-z])v\.?\s?e\.?([^a-z]|$)|vuelta europa/.test(t),
    tour_type: "Vuelta Europa",
    operator: "SPT",
    meeting: "Markt",
    period: "PM",
  },
  {
    name: "cvc",
    test: (t) => /\bcvc\b/.test(t),
    tour_type: "CVC",
    operator: "SPT",
    meeting: "Markt",
    period: "PM",
  },
  {
    name: "bilingue",
    test: (t) => /^brujas\s+am$/.test(t),
    tour_type: "Bilingue",
    operator: "SPT",
    meeting: "Bargeplein",
    period: "AM",
  },
];

const DEFAULT_CITY = "Brugge";
const DEFAULT_MEETING = "Bargeplein";

// ─── Utilidades ─────────────────────────────────────────────────────────────
const TITLE_RE = /^[\u{1F539}\u{1F538}\u{1F537}\u{1F536}]/u;
const DATE_RE = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\s*:?$/;
const SEP_RE = /^(?:⸻+|[\s_\-–—=*~]{3,})$/;

function cleanLine(raw: string): string {
  return raw
    .replace(/[\u200B-\u200F\u2060\uFEFF]/g, "")
    .replace(/\u00A0/g, " ")
    .replace(/[*_~]/g, "") // marcas de negrita/cursiva de WhatsApp
    .replace(/\s+/g, " ")
    .trim();
}

function isoDate(day: number, month: number, year: number): string | null {
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) return null;
  return dt.toISOString().slice(0, 10);
}

function hhmm(h: string, m: string): string | null {
  const hh = +h;
  const mm = +m;
  if (hh > 23 || mm > 59) return null;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

function periodFromHour(hhmmStr: string): Period {
  return parseInt(hhmmStr.slice(0, 2), 10) < 13 ? "AM" : "PM";
}

interface TitleInfo {
  rawTitle: string;
  tour_type: string;
  operator: string | null;
  city: string;
  meeting_point: string;
  period: Period | null;
  arrival: string | null;
  club60: boolean;
  multiplier: number | null;
  notes: string[];
  assumptions: string[];
}

function parseTitle(rawLine: string): TitleInfo {
  const rawTitle = rawLine.replace(TITLE_RE, "").trim();
  const notes: string[] = [];
  const assumptions: string[] = [];

  // "Descripción – pista de operador"  (guion largo/medio, o " - " con espacios)
  const m = rawTitle.match(/^(.*?)\s*(?:[–—]|\s-\s)\s*(.+)$/);
  const left = (m ? m[1] : rawTitle).trim();
  const right = m ? m[2].trim() : null;

  let hintOperator: string | null = null;
  if (right) {
    const known = KNOWN_OPERATORS[norm(right)];
    if (known) hintOperator = known;
    else notes.push(right); // p. ej. "en portugués"
  }

  const full = norm(`${left} ${right ?? ""}`);
  const rule = RULES.find((r) => r.test(full));

  // Hora en el título ("Brujas 11:00")
  let arrival: string | null = null;
  const tm = left.match(/(\d{1,2})\s*[:.h]\s*(\d{2})/);
  if (tm) arrival = hhmm(tm[1], tm[2]);

  // AM/PM explícitos en el título (el primero que aparezca)
  const pm = norm(left).match(/(^|[^a-z])(am|pm)([^a-z]|$)/);
  let period: Period | null = pm ? (pm[2].toUpperCase() as Period) : null;
  if (!period && arrival) period = periodFromHour(arrival);
  if (!period && rule?.period) period = rule.period;
  if (rule?.club60 && !pm) period = null; // Club 60: el periodo nunca se fuerza

  // "× 6", "x2"
  const mult = norm(left).match(/(?:×|x)\s*(\d+)/);
  const multiplier = mult ? +mult[1] : null;

  let tour_type: string;
  if (rule) tour_type = rule.tour_type;
  else {
    tour_type = left
      .replace(/(\d{1,2})\s*[:.h]\s*(\d{2})/, "")
      .replace(/\s+/g, " ")
      .trim() || rawTitle;
    assumptions.push(`tipo '${tour_type}' no reconocido: se usa el texto tal cual`);
  }

  const operator = hintOperator ?? rule?.operator ?? null;
  if (!operator) assumptions.push("sin operador");

  const city = rule?.city ?? DEFAULT_CITY;
  const meeting = rule?.meeting ?? DEFAULT_MEETING;
  if (!rule?.meeting) assumptions.push(`encuentro por defecto (${DEFAULT_MEETING})`);

  return {
    rawTitle,
    tour_type,
    operator,
    city,
    meeting_point: meeting,
    period,
    arrival,
    club60: !!rule?.club60,
    multiplier,
    notes,
    assumptions,
  };
}

// ─── Parser principal ───────────────────────────────────────────────────────
interface Group {
  date: string;
  titles: TitleInfo[];
  expediente: string | null;
  leader: string | null;
  pax: number | null;
  arrival: string | null;
  notes: string[];
  hasDetails: boolean;
}

export function parseWhatsApp(text: string, year: number): WaParseResult {
  const tours: WaTour[] = [];
  const ignored: string[] = [];
  let headerMonth: string | null = null;

  let date: string | null = null;
  let group: Group | null = null;

  const flush = () => {
    if (!group) return;
    const g = group;
    group = null;
    g.titles.forEach((t, idx) => {
      const first = idx === 0;
      const base = {
        date: g.date,
        rawTitle: t.rawTitle,
        operator: t.operator,
        city: t.city,
        meeting_point: t.meeting_point,
        expediente: t.club60 ? null : g.expediente,
        leader: g.leader,
      };
      if (t.club60) {
        // Club de los 60: SIEMPRE dos tours
        for (const k of [1, 2]) {
          const notes = [...t.notes];
          if (k === 1) {
            if (t.multiplier) notes.push(`Total ${t.multiplier} guías (WhatsApp)`);
            if (first) notes.push(...g.notes);
          }
          tours.push({
            ...base,
            tour_type: t.tour_type,
            period: t.period,
            pax: null,
            arrival: null,
            notes,
            club60: true,
            c60Index: k,
            assumptions: k === 1 ? t.assumptions : [],
          });
        }
        return;
      }
      tours.push({
        ...base,
        tour_type: t.tour_type,
        period: t.period ??
          (first && g.arrival ? periodFromHour(g.arrival) : null),
        pax: first ? g.pax : null,
        arrival: first ? (t.arrival ?? g.arrival) : t.arrival,
        notes: [...t.notes, ...(first ? g.notes : [])],
        club60: false,
        c60Index: null,
        assumptions: t.assumptions,
      });
    });
  };

  for (const raw of text.split(/\r?\n/)) {
    const line = cleanLine(raw);
    if (!line) continue;

    if (SEP_RE.test(line)) {
      flush();
      continue;
    }

    const dm = line.match(DATE_RE);
    if (dm) {
      flush();
      let y = dm[3] ? +dm[3] : year;
      if (y < 100) y += 2000;
      date = isoDate(+dm[1], +dm[2], y);
      if (!date) ignored.push(line);
      continue;
    }

    if (TITLE_RE.test(raw.trim())) {
      if (!date) {
        ignored.push(line);
        continue;
      }
      // Nuevo 🔹: si el bloque ya tenía detalles, es un bloque nuevo
      if (group && group.hasDetails) flush();
      if (!group) {
        group = {
          date,
          titles: [],
          expediente: null,
          leader: null,
          pax: null,
          arrival: null,
          notes: [],
          hasDetails: false,
        };
      }
      group.titles.push(parseTitle(line));
      continue;
    }

    // Línea de detalle ("• ...")
    const detail = line.replace(/^[•·▪▫●○\-–—>]+\s*/, "").trim();
    if (!group) {
      if (!date && !headerMonth && /^[a-záéíóúñ]+\b/i.test(detail) &&
        !/\d/.test(detail)) {
        headerMonth = detail.replace(/[^\p{L}\s]/gu, "").trim() || null;
      } else ignored.push(line);
      continue;
    }
    group.hasDetails = true;

    // Expediente
    let mm = detail.match(/^expediente\s*:?\s*([\d][\d\-]*)\s*$/i);
    if (mm) {
      group.expediente = mm[1].replace(/-+$/, "");
      continue;
    }
    // TL
    mm = detail.match(/^tl\s*:\s*(.+)$/i);
    if (mm) {
      if (/^pendiente/i.test(mm[1].trim())) group.notes.push("TL pendiente");
      else group.leader = mm[1].trim();
      continue;
    }
    // Hora orientativa
    mm = detail.match(/^hora(?:\s+\w+)?\s*:?\s*(\d{1,2})\s*[:.h]\s*(\d{2})\b/i);
    if (mm) {
      group.arrival = hhmm(mm[1], mm[2]);
      continue;
    }
    // Pax (el resto de la línea, si lo hay, va a notas)
    mm = detail.match(/(\d+)\s*pax\b/i);
    if (mm && group.pax === null) {
      group.pax = +mm[1];
      const rest = detail
        .replace(mm[0], "")
        .replace(/^[\s·,;:\-–—]+|[\s·,;:\-–—]+$/g, "")
        .trim();
      if (rest) group.notes.push(rest);
      continue;
    }
    // Todo lo demás: notas, tal cual
    group.notes.push(detail);
  }
  flush();

  return { tours, ignored, headerMonth };
}

// ─── Asignación de IDs (pura: recibe lo que ya hay en la BD) ────────────────
export interface ExistingTour {
  service_id: string;
  date: string;
  tour_type: string | null;
  period: string | null;
  provider_id: string | null;
}

export interface AssignedTour {
  tour: WaTour;
  service_id: string;
  generated: boolean;
  matched: ExistingTour | null; // tour que ya existía en la BD
}

export function assignIds(
  tours: WaTour[],
  existing: ExistingTour[],
  visolumeProviderId: string | null,
): AssignedTour[] {
  const used = new Set(existing.map((e) => e.service_id));
  const claimed = new Set<string>();
  const mine = existing.filter((e) =>
    visolumeProviderId ? e.provider_id === visolumeProviderId : true
  );
  const byId = new Map(mine.map((e) => [e.service_id, e]));
  const out: AssignedTour[] = [];

  const take = (id: string, ex: ExistingTour | null, generated: boolean, t: WaTour) => {
    claimed.add(id);
    used.add(id);
    out.push({ tour: t, service_id: id, generated, matched: ex });
  };

  for (const t of tours) {
    const ymd = t.date.replace(/-/g, "");

    // 1) Club de los 60
    if (t.club60) {
      const id = `C60-${ymd}#${t.c60Index}`;
      take(id, byId.get(id) ?? null, true, t);
      continue;
    }

    // 2) Con expediente: ID base "<exp>-1"; se reconoce lo que ya existe
    if (t.expediente) {
      const E = t.expediente;
      const cands = mine.filter((e) =>
        e.date === t.date && !claimed.has(e.service_id) &&
        (e.service_id === E || e.service_id.startsWith(`${E}-`) ||
          e.service_id.startsWith(`${E}@`))
      );
      const cand = cands.find((e) => t.period && e.period === t.period) ??
        (t.period ? cands.find((e) => !e.period) : cands[0]);
      if (cand) {
        take(cand.service_id, cand, false, t);
        continue;
      }
      const base = `${E}-1`;
      let id = base;
      if (used.has(id)) {
        id = `${base}@${t.period ?? t.date}`;
        let n = 2;
        while (used.has(id)) id = `${base}@${t.date}#${n++}`;
      }
      take(id, null, false, t);
      continue;
    }

    // 3) Sin expediente: se reconoce un tour del mismo día y tipo; si no, TM-…
    const sameType = mine.filter((e) =>
      e.date === t.date && !claimed.has(e.service_id) &&
      norm(e.tour_type) === norm(t.tour_type)
    );
    if (sameType.length === 1) {
      take(sameType[0].service_id, sameType[0], sameType[0].service_id.startsWith("TM-"), t);
      continue;
    }
    const gen = `TM-${ymd}-${slug(t.operator, 8)}-${slug(t.leader, 14)}`;
    let id = gen;
    let n = 2;
    while (used.has(id)) id = `${gen}-${n++}`;
    take(id, null, true, t);
  }
  return out;
}