import { useEffect, useState } from "react";
import { Loader2, Save, X } from "lucide-react";
import {
  fetchTourEditRow,
  loadRefData,
  updateTourFields,
  type RefData,
} from "../services/consultor.adapter";

// Editor de tour (equivale al modo edición de EventBody).
interface TourEditState {
  provider_id: string | null;
  tour_operator_id: string | null;
  tour_type: string;
  meeting_point: string;
  tour_leader_id: string | null;
  tour_leader_phone: string;
  notes: string;
  pax: number;
}

export default function TourEditForm({
  tourId,
  onSaved,
  onCancel,
}: {
  tourId: string;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<TourEditState | null>(null);
  const [refs, setRefs] = useState<RefData | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [r, data] = await Promise.all([
          loadRefData(),
          fetchTourEditRow(tourId),
        ]);
        if (cancelled) return;
        setRefs(r);
        setForm({
          provider_id: data.provider_id,
          tour_operator_id: data.tour_operator_id,
          tour_type: data.tour_type ?? "",
          meeting_point: data.meeting_point ?? "",
          tour_leader_id: data.tour_leader_id,
          tour_leader_phone: data.tour_leader_phone ?? "",
          notes: data.notes ?? "",
          pax: data.pax ?? 0,
        });
      } catch (err) {
        if (!cancelled)
          setError(
            err instanceof Error ? err.message : "No se pudo cargar el tour.",
          );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tourId]);

  if (!form || !refs) {
    return (
      <div className="py-3 flex items-center gap-2 text-xs opacity-60">
        {error ? (
          <span className="text-error">{error}</span>
        ) : (
          <>
            <Loader2 size={14} className="animate-spin" /> Cargando…
          </>
        )}
      </div>
    );
  }

  const set = <K extends keyof TourEditState>(k: K, v: TourEditState[K]) =>
    setForm((f) => (f ? { ...f, [k]: v } : f));

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await updateTourFields(tourId, {
        provider_id: form.provider_id,
        tour_operator_id: form.tour_operator_id,
        tour_type: form.tour_type.trim() || null,
        meeting_point: form.meeting_point.trim() || null,
        tour_leader_id: form.tour_leader_id,
        tour_leader_phone: form.tour_leader_phone.trim() || null,
        notes: form.notes.trim() || null,
        pax: form.pax,
      });
    } catch (e) {
      setSaving(false);
      setError(`No se pudo guardar: ${(e as Error).message}`);
      return;
    }
    setSaving(false);
    onSaved();
  };

  const lbl = "text-[10px] font-bold opacity-45 uppercase tracking-wider";
  const field = "w-full rounded-lg text-xs";

  return (
    <div className="flex flex-col gap-2.5 py-2">
      <label className="flex flex-col gap-1">
        <span className={lbl}>Proveedor</span>
        <select
          className={`select select-bordered select-sm ${field}`}
          value={form.provider_id ?? ""}
          onChange={(e) => set("provider_id", e.target.value || null)}
        >
          <option value="">Sin asignar</option>
          {refs.providers.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className={lbl}>Operador</span>
        <select
          className={`select select-bordered select-sm ${field}`}
          value={form.tour_operator_id ?? ""}
          onChange={(e) => set("tour_operator_id", e.target.value || null)}
        >
          <option value="">Sin asignar</option>
          {refs.operators.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className={lbl}>Tipo de tour</span>
        <input
          className={`input input-bordered input-sm ${field}`}
          value={form.tour_type}
          onChange={(e) => set("tour_type", e.target.value)}
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className={lbl}>Punto de encuentro</span>
        <input
          className={`input input-bordered input-sm ${field}`}
          value={form.meeting_point}
          onChange={(e) => set("meeting_point", e.target.value)}
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className={lbl}>Guía correo</span>
        <select
          className={`select select-bordered select-sm ${field}`}
          value={form.tour_leader_id ?? ""}
          onChange={(e) => {
            const leader = refs.leaders.find((l) => l.id === e.target.value);
            setForm((f) =>
              f
                ? {
                    ...f,
                    tour_leader_id: e.target.value || null,
                    tour_leader_phone: leader?.phone ?? f.tour_leader_phone,
                  }
                : f,
            );
          }}
        >
          <option value="">Sin asignar</option>
          {refs.leaders.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
        <input
          className={`input input-bordered input-sm ${field}`}
          placeholder="Teléfono (34 600...)"
          value={form.tour_leader_phone}
          onChange={(e) => set("tour_leader_phone", e.target.value)}
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className={lbl}>Observaciones</span>
        <textarea
          rows={2}
          className="textarea textarea-bordered textarea-sm w-full rounded-lg text-xs"
          value={form.notes}
          onChange={(e) => set("notes", e.target.value)}
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className={lbl}>Pax</span>
        <input
          type="number"
          min={0}
          className="input input-bordered input-sm w-24 rounded-lg text-xs"
          value={form.pax}
          onChange={(e) => set("pax", Number(e.target.value))}
        />
      </label>

      {error && <p className="text-xs text-error">{error}</p>}

      <div className="flex gap-2 justify-end pt-1">
        <button
          onClick={onCancel}
          disabled={saving}
          className="btn btn-ghost btn-xs"
        >
          <X size={12} /> Cancelar
        </button>
        <button
          onClick={save}
          disabled={saving}
          className="btn btn-primary btn-xs gap-1"
        >
          {saving ? (
            <Loader2 size={12} className="animate-spin" />
          ) : (
            <Save size={12} />
          )}
          Guardar
        </button>
      </div>
    </div>
  );
}
