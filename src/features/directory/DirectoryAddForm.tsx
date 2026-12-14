import { useState } from "react";
import { Plus } from "lucide-react";
import { addLeader, addOperator } from "./services/directory.adapter";
import type { DirectoryItem } from "./services/directory.types";
import { errorMessage, type ListKind } from "./directoryUtils";

const SINGULAR: Record<ListKind, string> = {
  operator: "operador",
  leader: "guía correo",
};

const PLACEHOLDER_RE = /^[0\s.\-–—]*$/;

export default function DirectoryAddForm({
  kind,
  providerId,
  providerOperators,
  onAdded,
}: {
  kind: ListKind;
  /** null = tarjeta "Sin proveedor". */
  providerId: string | null;
  /** Operadores del proveedor: un guía correo nuevo se cuelga de uno de ellos. */
  providerOperators: DirectoryItem[];
  onAdded: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [operatorId, setOperatorId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Un guía correo dentro de un proveedor necesita un operador de ese proveedor
  // para que aparezca en su lista (no tiene proveedor propio).
  const needsOperator = kind === "leader" && providerId !== null;
  const cannotAdd = needsOperator && providerOperators.length === 0;

  function reset() {
    setName("");
    setPhone("");
    setOperatorId("");
    setError(null);
    setOpen(false);
  }

  async function submit() {
    const clean = name.trim();
    if (!clean || PLACEHOLDER_RE.test(clean)) {
      setError("Escribe un nombre válido.");
      return;
    }
    if (needsOperator && !operatorId) {
      setError("Elige el operador al que pertenece.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      if (kind === "operator") {
        await addOperator(clean, providerId);
      } else {
        await addLeader(clean, phone.trim(), operatorId || null);
      }
      reset();
      await onAdded();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <div className="flex flex-col gap-1">
        <button
          className="btn btn-outline btn-sm gap-1.5 w-fit"
          onClick={() => setOpen(true)}
          disabled={cannotAdd}
        >
          <Plus size={15} />
          Añadir {SINGULAR[kind]}
        </button>
        {cannotAdd && (
          <span className="text-xs opacity-60">
            Añade primero un operador a este proveedor.
          </span>
        )}
      </div>
    );
  }

  const onEnter = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") submit();
    if (e.key === "Escape") reset();
  };

  return (
    <div className="rounded-2xl border border-primary/30 bg-base-100 [html[data-theme='light']_&]:bg-white shadow-sm p-4 flex flex-col gap-2">
      <span className="text-xs font-bold opacity-60 uppercase tracking-wide">
        Nuevo {SINGULAR[kind]}
      </span>

      <input
        autoFocus
        type="text"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={onEnter}
        placeholder="Nombre"
        className="input input-bordered input-sm w-full"
      />

      {kind === "leader" && (
        <>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            onKeyDown={onEnter}
            placeholder="Teléfono (34 600...) — opcional"
            className="input input-bordered input-sm w-full"
          />
          <select
            value={operatorId}
            onChange={(e) => setOperatorId(e.target.value)}
            className="select select-bordered select-sm w-full"
          >
            <option value="">
              {needsOperator ? "Elige operador…" : "Sin operador"}
            </option>
            {providerOperators.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </>
      )}

      {error && <p className="text-xs text-error">{error}</p>}

      <div className="flex justify-end gap-2">
        <button
          className="btn btn-ghost btn-sm"
          onClick={reset}
          disabled={busy}
        >
          Cancelar
        </button>
        <button
          className="btn btn-primary btn-sm"
          onClick={submit}
          disabled={busy || !name.trim()}
        >
          {busy ? "Añadiendo..." : "Añadir"}
        </button>
      </div>
    </div>
  );
}
