// Formulario de la ficha y radios del tour: se guardan al pulsar "Guardar".
import { useEffect, useState } from "react";
import {
  fetchTourRadios,
  saveTourRadios,
  type CalendarEvent,
} from "../../../shared/domain/tours";
import type { RadioDraft, TourFormState, UpdateTourFn } from "./types";

export function useTourForm(
  event: CalendarEvent,
  isAdmin: boolean,
  onUpdate: UpdateTourFn,
) {
  const meta: NonNullable<CalendarEvent["meta"]> = event.meta ?? {};
  const [editing, setEditing] = useState(false);
  const [, setSaving] = useState(false);

  const [form, setForm] = useState<TourFormState>({
    tour_type: event.tour,
    date: event.date,
    city: meta.city ?? "",
    language: meta.language ?? null,
    pax: meta.pax ?? 0,
    meeting_point: meta.meetingPoint ?? "",
    notes: meta.notes ?? "",
    provider_id: meta.providerId ?? null,
    tour_operator_id: meta.operatorId ?? null,
    tour_leader_id: meta.tourLeaderId ?? null,
    tour_leader_phone: meta.leaderPhone ?? null,
    arrival_time: meta.arrivalTime ?? "",
    visita_o_tour: meta.visitaOTour ?? "",
    almuerzo: meta.almuerzo ?? "",
    cena: meta.cena ?? "",
    transporte: meta.transporte ?? "",
    contacto_transporte: meta.contactoTransporte ?? "",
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
        (meta.sheetSource ?? "").trim().toLowerCase() === "bruselas";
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

  return { form, setForm, radios, setRadios, editing, handleToggleEdit };
}
