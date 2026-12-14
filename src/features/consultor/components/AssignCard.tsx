import { useEffect, useMemo, useState } from "react";
import { Check, Loader2, UserPlus } from "lucide-react";
import {
  assignGuideToTour,
  type GuideSlot,
} from "../../../shared/domain/tours";
import {
  eventPeriod,
  dayOf,
  guideStateFor,
  isFinalized,
  slotGuide,
} from "../agenda";
import { GUIDE_STATE_LABEL, SLOTS } from "../constants";
import { shortDate } from "../dates";
import type { Agenda, AssignProposal, GuideInfo } from "../types";

// Propuesta de asignación: la coordinadora elige guía y puesto y confirma.
// Mila nunca asigna por su cuenta.
export default function AssignCard({
  proposal,
  agenda,
  onChanged,
}: {
  proposal: AssignProposal;
  agenda: Agenda;
  onChanged: () => void;
}) {
  const event = agenda.events.find((e) => e.id === proposal.tourId);

  const candidates = useMemo(() => {
    if (!event) return [];
    const named = proposal.guideIds
      .map((id) => agenda.guides.find((g) => g.id === id))
      .filter((g): g is GuideInfo => !!g);
    if (named.length) return named;
    return agenda.guides.filter(
      (g) => guideStateFor(agenda, g.id, event) === "free",
    );
  }, [agenda, event, proposal.guideIds]);

  const [guideId, setGuideId] = useState("");
  const [slot, setSlot] = useState<GuideSlot | "">("");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Valores por defecto: primer guía libre y puesto pedido (o primero vacío).
  useEffect(() => {
    if (!event || guideId || done) return;
    const firstFree = candidates.find(
      (g) => guideStateFor(agenda, g.id, event) === "free",
    );
    if (firstFree) setGuideId(firstFree.id);
  }, [agenda, event, candidates, guideId, done]);

  useEffect(() => {
    if (!event || slot || done) return;
    const free = SLOTS.filter((s) => !slotGuide(event, s.metaKey));
    const wanted = free.find((s) => s.key === proposal.slot);
    const pick = wanted ?? free[0];
    if (pick) setSlot(pick.key);
  }, [event, slot, proposal.slot, done]);

  if (!event) return null;

  const locked = isFinalized(event);
  const noFreeSlot = SLOTS.every((s) => !!slotGuide(event, s.metaKey));
  const canConfirm = !!guideId && !!slot && !saving && !locked;

  const confirm = async () => {
    if (!guideId || !slot) return;
    setSaving(true);
    setError(null);
    try {
      await assignGuideToTour(event.id, guideId, slot);
      const g = agenda.guides.find((x) => x.id === guideId);
      const s = SLOTS.find((x) => x.key === slot);
      setDone(`${g?.name ?? "Guía"} asignado/a como ${s?.label ?? "guía"}.`);
      onChanged();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo asignar el guía.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border border-indigo-500/25 bg-gradient-to-br from-indigo-500/5 to-fuchsia-500/5 p-3 flex flex-col gap-2.5">
      <div className="flex items-center gap-2 text-xs">
        <UserPlus size={14} className="text-indigo-500 shrink-0" />
        <span className="font-bold truncate">
          {shortDate(dayOf(event))} · {eventPeriod(event)} · {event.tour}
        </span>
      </div>
      <span className="text-[11px] opacity-55 -mt-1.5 truncate">
        {event.meta?.operatorName ?? "Sin operador"}
        {event.meta?.pax ? ` · pax ${event.meta.pax}` : ""}
      </span>

      {done ? (
        <div className="flex items-center gap-2 text-xs font-semibold text-success">
          <Check size={14} /> {done}
        </div>
      ) : locked ? (
        <p className="text-xs opacity-60">
          Tour finalizado: no se pueden cambiar los guías.
        </p>
      ) : noFreeSlot ? (
        <p className="text-xs opacity-60">
          Este tour ya tiene los 4 puestos ocupados. Quita a alguien desde la
          ficha del tour para asignar otro guía.
        </p>
      ) : (
        <>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-bold opacity-45 uppercase tracking-wider">
              Guía
            </span>
            <select
              value={guideId}
              onChange={(e) => setGuideId(e.target.value)}
              className="select select-bordered select-sm w-full rounded-lg text-xs bg-base-100"
            >
              <option value="" disabled>
                {candidates.length
                  ? "Elige un guía"
                  : "Nadie libre en esa franja"}
              </option>
              {candidates.map((g) => {
                const st = guideStateFor(agenda, g.id, event);
                return (
                  <option key={g.id} value={g.id} disabled={st !== "free"}>
                    {g.name} — {GUIDE_STATE_LABEL[st]}
                  </option>
                );
              })}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] font-bold opacity-45 uppercase tracking-wider">
              Puesto
            </span>
            <select
              value={slot}
              onChange={(e) => setSlot(e.target.value as GuideSlot)}
              className="select select-bordered select-sm w-full rounded-lg text-xs bg-base-100"
            >
              {SLOTS.map((s) => {
                const occ = slotGuide(event, s.metaKey);
                return (
                  <option key={s.key} value={s.key} disabled={!!occ}>
                    {s.label}
                    {occ ? ` — ocupado (${occ.name})` : ""}
                  </option>
                );
              })}
            </select>
          </label>

          {error && <p className="text-xs text-error">{error}</p>}

          <button
            onClick={confirm}
            disabled={!canConfirm}
            className="btn btn-sm border-none text-white bg-gradient-to-br from-indigo-500 to-fuchsia-500 hover:opacity-90 disabled:opacity-30 gap-1.5"
          >
            {saving ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Check size={14} />
            )}
            Confirmar asignación
          </button>
        </>
      )}
    </div>
  );
}
