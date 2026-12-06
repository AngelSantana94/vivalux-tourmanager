// ═══════════════════════════════════════════════════════════════════════════
// Parser de la pestaña oficial de Visolume ("<Mes> 2026").
// Lógica pura (sin red ni BD): se puede probar en local.
//
// Diferencias con el parseAgenda de Bespoke:
//  1. CLUB DE LOS 60 — cada fila es un tour propio. Si no trae ID se le asigna
//     C60-AAAAMMDD#1, #2... por orden de aparición ese día (sin aleatorios)
//     y el import lo escribe de vuelta en la celda. Nunca se fuerza el periodo.
//  2. ID REPETIDO — mismo ID el mismo día con distinto turno: el primero
//     conserva el ID y el siguiente pasa a "<ID>@PM" (o @AM / @NT). Si no se
//     puede distinguir por turno, "<ID>@<fecha>" y, en último caso, "#n".
//  3. PROVEEDOR — filas de otro proveedor se omiten (capa de seguridad).
//  4. CELDAS COMBINADAS — applyMergeFill() rellena, SOLO en filas de Club 60,
//     las celdas vacías de una combinación con el valor de su celda ancla
//     (la API de Sheets solo devuelve el valor en la primera fila).
// ═══════════════════════════════════════════════════════════════════════════
import {
  type Cell,
  clean,
  GENERATED_ID_PREFIX,
  mapColumns,
  norm,
  parseArrival,
  parseDate,
  parseDateTime,
  type ParsedRecord,
  parseMoney,
  parsePax,
  type ParseResult,
  parseTime,
  parseYesNo,
  slug,
} from "../_shared/sheet-core.ts";

export const CLUB60_RE = /club\s*(de\s*los\s*)?60/;
export const isClub60 = (type: unknown): boolean => CLUB60_RE.test(norm(type));
const C60_ID_RE = /^C60-(\d{8})#(\d+)$/;

export interface MergeRange {
  startRowIndex: number;
  endRowIndex: number; // exclusivo
  startColumnIndex: number;
  endColumnIndex: number; // exclusivo
}

export function headerRowIndex(rows: Cell[][]): number {
  const i = rows.findIndex((r) =>
    (r ?? []).some((c) => norm(c).includes("id servicio"))
  );
  return i === -1 ? 0 : i;
}

// Rellena (mutando `rows`) las celdas vacías de las combinaciones verticales
// con el valor de la celda ancla, solo en filas cuyo Tipo es Club 60.
export function applyMergeFill(
  rows: Cell[][],
  merges: MergeRange[],
  typeCol: number,
): number {
  if (typeCol === -1) return 0;
  let filled = 0;
  for (const m of merges) {
    if (m.endRowIndex - m.startRowIndex < 2) continue;
    const anchor = rows[m.startRowIndex];
    if (!anchor || !isClub60(anchor[typeCol])) continue; // solo si el ancla también es Club 60
    for (let r = m.startRowIndex + 1; r < m.endRowIndex; r++) {
      const row = rows[r];
      if (!row || !isClub60(row[typeCol])) continue;
      for (let col = m.startColumnIndex; col < m.endColumnIndex; col++) {
        const blank = row[col] == null || String(row[col]).trim() === "";
        const v = anchor[col];
        if (blank && v != null && String(v).trim() !== "") {
          while (row.length <= col) row.push(null);
          row[col] = v;
          filled++;
        }
      }
    }
  }
  return filled;
}

export interface ParseOptions {
  isOwnProvider?: (providerName: string) => boolean;
}

export function parseAgendaVisolume(
  rows: Cell[][],
  opts: ParseOptions = {},
): ParseResult {
  const skipped: ParseResult["skipped"] = [];
  const duplicates: ParseResult["duplicates"] = [];
  const records: ParsedRecord[] = [];
  const refs: ParseResult["refs"] = [];
  const meta: ParseResult["meta"] = [];

  const hIdx = headerRowIndex(rows);
  const rawHeaders = rows[hIdx] || [];
  const { c, missingColumns, ignoredHeaders } = mapColumns(rawHeaders);
  const get = (r: Cell[], i: number): Cell => (i === -1 ? null : r[i]);

  // IDs de Club 60 que ya están escritos en la hoja (para no repetir números)
  const usedC60 = new Map<string, Set<number>>();
  for (let n = hIdx + 1; n < rows.length; n++) {
    const raw = clean(get(rows[n] || [], c.id))?.replace(/\s+/g, "");
    const m = raw?.match(C60_ID_RE);
    if (m) {
      const set = usedC60.get(m[1]) ?? new Set<number>();
      set.add(+m[2]);
      usedC60.set(m[1], set);
    }
  }

  for (let n = hIdx + 1; n < rows.length; n++) {
    const r = rows[n] || [];
    const excelRow = n + 1;

    const rawId = clean(get(r, c.id));
    const operator = clean(get(r, c.operator));
    const leader = clean(get(r, c.leader));

    if (
      !rawId && !operator && !leader &&
      (get(r, c.date) == null || get(r, c.date) === "")
    ) continue;
    if (
      rawId && (/^columna\d+$/i.test(rawId) || norm(rawId) === "id servicio")
    ) continue;

    const providerRaw = clean(get(r, c.provider));
    if (
      providerRaw && opts.isOwnProvider && !opts.isOwnProvider(providerRaw)
    ) {
      skipped.push({
        row: excelRow,
        id: rawId,
        reason: `Proveedor '${providerRaw}' no es de este Sheet`,
      });
      continue;
    }

    const date = parseDate(get(r, c.date));
    if (!date) {
      skipped.push({
        row: excelRow,
        id: rawId,
        reason: `Fecha inválida o vacía (${JSON.stringify(get(r, c.date))})`,
      });
      continue;
    }

    const tourType = clean(get(r, c.type));
    const club60 = isClub60(tourType);
    const noId = !rawId || /^sin\s*id$/i.test(rawId);

    let service_id: string;
    if (noId && club60) {
      const key = date.replace(/-/g, "");
      const used = usedC60.get(key) ?? new Set<number>();
      usedC60.set(key, used);
      let k = 1;
      while (used.has(k)) k++;
      used.add(k);
      service_id = `C60-${key}#${k}`;
    } else if (noId) {
      service_id = `${GENERATED_ID_PREFIX}${date.replace(/-/g, "")}-${
        slug(operator, 8)
      }-${slug(leader, 14)}`;
    } else {
      service_id = rawId!.replace(/\s+/g, "");
    }

    const { pax, raw: paxRaw } = parsePax(get(r, c.pax));
    const noteParts = [
      clean(get(r, c.notes)),
      clean(get(r, c.comments)),
      paxRaw ? `Pax original: ${paxRaw}` : null,
    ].filter(Boolean) as string[];

    const periodRaw = clean(get(r, c.period));
    // "FULL DAY" con espacio también vale. La BD acepta AM, PM, NT y FULLDAY.
    const periodKey = periodRaw?.toUpperCase().replace(/\s+/g, "");
    const period =
      periodKey && ["AM", "PM", "NT", "FULLDAY"].includes(periodKey)
        ? periodKey
        : "NT"; // vacío o no válido -> NT (sin hora)

    records.push({
      service_id,
      date,
      start_time: parseTime(get(r, c.start)),
      end_time: parseTime(get(r, c.end)),
      tour_leader_phone: clean(get(r, c.phone)),
      tour_type: tourType,
      city: clean(get(r, c.city)) ?? "Brugge",
      pax,
      meeting_point: clean(get(r, c.meeting)) ?? "Bargeplein",
      status: clean(get(r, c.status)) ?? "Confirmado",
      notes: noteParts.length ? noteParts.join(" | ") : null,
      period,
      ...(c.arrival !== -1
        ? { arrival_time: parseArrival(get(r, c.arrival)) }
        : {}),
      ...(c.chargeGuide !== -1
        ? { charge_to_guide: parseMoney(get(r, c.chargeGuide)) }
        : {}),
      ...(c.toInvoice !== -1 ? { to_invoice: clean(get(r, c.toInvoice)) } : {}),
      ...(c.localCommission !== -1
        ? { local_guide_commission: parseMoney(get(r, c.localCommission)) }
        : {}),
      ...(c.noDirectPay !== -1
        ? { no_direct_payment: parseYesNo(get(r, c.noDirectPay)) }
        : {}),
      ...(c.mgmtCommission !== -1
        ? { management_commission: parseMoney(get(r, c.mgmtCommission)) }
        : {}),
    });
    meta.push({
      row: excelRow,
      generated: noId,
      club60,
      sheetLastEdit: parseDateTime(get(r, c.lastEdit)),
    });
    refs.push({
      tour_operator_id: operator,
      provider_id: providerRaw,
      guide_lead_id: clean(get(r, c.lead)),
      backup_1_id: clean(get(r, c.backup1)),
      backup_2_id: clean(get(r, c.backup2)),
      backup_3_id: clean(get(r, c.backup3)),
      tour_leader_id: leader,
    });
  }

  // ── IDs repetidos: se contrasta ID + turno (o fecha) ─────────────────────
  const seen = new Set<string>();
  const firstDate = new Map<string, string>();
  records.forEach((rec, i) => {
    const base = rec.service_id;
    if (!seen.has(base)) {
      seen.add(base);
      firstDate.set(base, rec.date);
      return;
    }
    let assigned: string | undefined;
    if (meta[i].generated) {
      let n = 2;
      while (seen.has(`${base}-${n}`)) n++;
      assigned = `${base}-${n}`;
    } else {
      const sameDay = firstDate.get(base) === rec.date;
      const candidates: string[] = [];
      if (sameDay && rec.period) candidates.push(`${base}@${rec.period}`);
      candidates.push(`${base}@${rec.date}`);
      assigned = candidates.find((x) => !seen.has(x));
      if (!assigned) {
        let n = 2;
        while (seen.has(`${base}@${rec.date}#${n}`)) n++;
        assigned = `${base}@${rec.date}#${n}`;
      }
      duplicates.push({ row: meta[i].row, original: base, assigned });
    }
    rec.service_id = assigned;
    seen.add(assigned);
    firstDate.set(assigned, rec.date);
  });

  return {
    records,
    refs,
    meta,
    idCol: c.id,
    skipped,
    duplicates,
    generatedIds: meta.filter((m) => m.generated).length,
    missingColumns,
    ignoredHeaders,
    columns: { backup3: c.backup3 !== -1 },
  };
}
