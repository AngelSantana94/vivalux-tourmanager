// Guarda el tour (o los dos del Club de los 60) y lo anota en su Sheet.
// Devuelve el motivo si el tour se creó pero el Sheet falló; si no, null.
import {
  VISOLUME_LANGUAGE,
  isVisolumeProvider,
} from "../../../../shared/domain/tours";
import {
  appendTourToSheet,
  fetchTakenServiceIds,
  insertManualTours,
  type ManualTourInsert,
} from "../../services/quickCreate.adapter";
import type { SheetChoice } from "../../services/quickCreate.types";
import { CLUB60_OPERATOR, CLUB60_TYPE, DEFAULT_LANGUAGE } from "./constants";
import {
  club60Ids,
  generateServiceId,
  isBespoke,
  isClub60,
  sheetDefaults,
  syncFunctionFor,
} from "./helpers";
import type { TourLists } from "./useTourLists";
import type { FormState } from "./types";

export async function saveTour(
  form: FormState,
  { findOrCreateProvider, findOrCreateOperator, findOrCreateLeader }: TourLists,
): Promise<string | null> {
  const providerName = form.provider_name.trim();

  // Qué Sheet le toca a este proveedor (null = no tiene: solo en la app).
  const syncFn = syncFunctionFor(providerName);

  // Agenda de destino (solo Bespoke; el resto no tiene dos).
  const sheet: SheetChoice | null = isBespoke(providerName) ? form.sheet : null;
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

    const taken = await fetchTakenServiceIds(wanted);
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

  const rows: ManualTourInsert[] = serviceIds.map((serviceId) => ({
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

  await insertManualTours(rows);

  // Solo si el proveedor tiene Sheet. Los demás quedan únicamente en la app.
  return syncFn ? appendTourToSheet(syncFn, serviceIds, sheet) : null;
}
