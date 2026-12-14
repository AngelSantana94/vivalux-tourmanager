import type { CalendarEvent, GuideRef, TourEvent } from "./types";
import { normalizePeriod } from "./period";
import { isVisolumeProvider, normalizeCity, VISOLUME_LANGUAGE } from "./rules";

// ─── ADAPTADOR: Supabase → CalendarEvent ──────────────────────────────────────
export function adaptTours(tours: TourEvent[]): CalendarEvent[] {
  return tours.map((t) => {
    const time = t.start_time ? t.start_time.slice(0, 5) : "00:00";

    const tourGuides = [t.guide_lead, t.backup_1, t.backup_2, t.backup_3]
      .filter((g): g is GuideRef => g !== null)
      .map((g) => ({ id: g.id, name: g.name, phone: g.phone, email: g.email }));

    return {
      id: t.id,
      tour: t.tour_type ?? "",
      date: t.date,
      time,
      meta: {
        source: "agenda",
        pax: t.pax ?? 0,
        period: normalizePeriod(t.period),
        operatorName: t.tour_operator?.name ?? null,
        // Para colorear las tarjetas por proveedor (solo 3): no depende de
        // ningún join, `provider_id` ya viene siempre en la fila de `tours`.
        providerId: t.provider_id ?? null,
        // Para mostrarlo como texto en EventBody ("Proveedor: X").
        providerName: t.provider?.name ?? null,
        // Color elegido en Directorio (providers.color). null = se usa el de siempre.
        providerColorHex: t.provider?.color ?? null,
        // Solo proveedores con dos colores (Bespoke): el de la agenda de Bruselas.
        providerColorBruselas: t.provider?.color_bruselas ?? null,
        // Degradados (2-3 colores) o null = sólido.
        providerGradient: t.provider?.gradient ?? null,
        providerGradientBruselas: t.provider?.gradient_bruselas ?? null,
        // Nombre del tour leader ("guía correo"); el teléfono sigue viniendo
        // aparte en tour_leader_phone (columna de texto directa en `tours`).
        tourLeaderName: t.tour_leader?.name ?? null,

        serviceId: t.service_id,
        noTime: t.start_time === null, // true => "00:00" es un relleno, no un dato real
        endTime: t.end_time ? t.end_time.slice(0, 5) : null,
        tourType: t.tour_type,
        city: normalizeCity(t.city),
        language:
          t.language?.trim() ||
          (isVisolumeProvider(t.provider?.name) ? VISOLUME_LANGUAGE : null),
        meetingPoint: t.meeting_point,
        arrivalTime: t.arrival_time ?? null,
        sheetSource: t.sheet_source ?? null,
        // Campos del Sheet de Bruselas (null en los tours de Brujas)
        visitaOTour: t.visita_o_tour ?? null,
        almuerzo: t.almuerzo ?? null,
        cena: t.cena ?? null,
        transporte: t.transporte ?? null,
        contactoTransporte: t.contacto_transporte ?? null,
        sheetExtra: t.sheet_extra ?? null,
        status: t.status,
        notes: t.notes,
        leaderPhone: t.tour_leader_phone,
        boardOrder: t.board_order ?? null,

        operatorId: t.tour_operator_id ?? null,
        tourLeaderId: t.tour_leader_id ?? null,

        // Guías asignados al tour (lead + back-ups), ya resueltos desde `guides`
        guideLead: t.guide_lead,
        backup1: t.backup_1,
        backup2: t.backup_2,
        backup3: t.backup_3,
        tourGuides,

        // Estado de confirmación de cada puesto (pending / accepted / rejected)
        assignments: t.assignments,
      },
    };
  });
}
