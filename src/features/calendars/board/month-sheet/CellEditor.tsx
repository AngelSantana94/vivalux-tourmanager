import {
  useEffect,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import type { CalendarEvent } from "../../../../shared/domain/tours";
import type { Column, Ctx, Move } from "./types";

// ─── EDITOR DE CELDA (input / select) ───────────────────────────────────────
// Enter → guarda y baja · Tab / Mayús+Tab → guarda y salta de lado · Esc →
// cancela · al perder el foco guarda. `done` evita que un Enter seguido del
// blur que provoca desmontar el campo guarde dos veces.
export default function CellEditor({
  col,
  ev,
  ctx,
  initial,
  onCommit,
  onCancel,
}: {
  col: Column;
  ev: CalendarEvent;
  ctx: Ctx;
  initial?: string;
  onCommit: (raw: string, move: Move) => void;
  onCancel: () => void;
}) {
  const done = useRef(false);
  const ref = useRef<HTMLInputElement & HTMLSelectElement>(null);

  const finish = (raw: string, move: Move) => {
    if (done.current) return;
    done.current = true;
    onCommit(raw, move);
  };
  const cancel = () => {
    if (done.current) return;
    done.current = true;
    onCancel();
  };

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    if (col.kind === "select") {
      try {
        (el as HTMLSelectElement).showPicker?.();
      } catch {
        /* algunos navegadores exigen gesto del usuario */
      }
    } else if (col.kind === "date") {
      /* el calendario del navegador se abre desde su icono */
    } else if (initial === undefined) {
      (el as HTMLInputElement).select?.();
    } else {
      const len = el.value.length;
      (el as HTMLInputElement).setSelectionRange?.(len, len);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onKey = (e: ReactKeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      cancel();
    } else if (e.key === "Enter") {
      e.preventDefault();
      finish((e.target as HTMLInputElement).value, "down");
    } else if (e.key === "Tab") {
      e.preventDefault();
      finish(
        (e.target as HTMLInputElement).value,
        e.shiftKey ? "left" : "right",
      );
    }
  };

  const base =
    "absolute inset-0 w-full h-full px-2 text-[12.5px] bg-base-100 text-base-content outline-none ring-2 ring-primary ring-inset z-10";

  if (col.kind === "select") {
    const opts = col.options?.(ctx) ?? [];
    const current = col.value(ev);
    return (
      <select
        ref={ref}
        className={base}
        defaultValue={current}
        onChange={(e) => finish(e.target.value, null)}
        onBlur={cancel}
        onKeyDown={onKey}
      >
        {/* Permite dejar el campo vacío (proveedor, operador, guía correo) */}
        {!col.required && <option value="">—</option>}
        {opts.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    );
  }

  return (
    <input
      ref={ref}
      className={`${base} ${col.center ? "text-center" : ""}`}
      type={
        col.kind === "number" ? "number" : col.kind === "date" ? "date" : "text"
      }
      min={col.kind === "number" ? 0 : undefined}
      defaultValue={initial ?? col.value(ev)}
      onBlur={(e) => finish(e.target.value, null)}
      onKeyDown={onKey}
    />
  );
}
