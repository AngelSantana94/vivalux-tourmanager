import { useCallback, useEffect, useMemo, useState } from "react";
import {
  fetchIsAdmin,
  fetchProviderColors,
} from "../Calendars/Services/Supabase.adapter";
import {
  fetchDirectory,
  type DirectoryData,
} from "./Services/Directory.adapter";
import DirectoryProvider, {
  AddProviderCard,
  ProviderCard,
  type ProviderData,
} from "./DirectoryProvider";
import ProviderEditModal from "./ProviderEditModal";
import { errorMessage, pairKey } from "./DirectoryUtils";

// Clave con la que se abre la tarjeta "Sin proveedor" (no tiene id real).
const NONE = "__none__";

type ProviderColors = Awaited<ReturnType<typeof fetchProviderColors>>;

// Qué muestra el modal: ninguno, uno nuevo ("new") o el proveedor con ese id.
type ModalState = null | "new" | { id: string };

export default function DirectoryView() {
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [data, setData] = useState<DirectoryData | null>(null);
  const [colors, setColors] = useState<ProviderColors>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [modal, setModal] = useState<ModalState>(null);

  const load = useCallback(async () => {
    try {
      const [dir, cols] = await Promise.all([
        fetchDirectory(),
        // Si falla, el directorio sigue funcionando con los colores por defecto.
        fetchProviderColors().catch(() => ({}) as ProviderColors),
      ]);
      setData(dir);
      setColors(cols);
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchIsAdmin()
      .then((ok) => {
        setIsAdmin(ok);
        if (ok) load();
        else setLoading(false);
      })
      .catch(() => {
        setIsAdmin(false);
        setLoading(false);
      });
  }, [load]);

  // Pares marcados como "no son el mismo".
  const dismissed = useMemo(
    () => new Set((data?.notDuplicates ?? []).map((p) => pairKey(p.a, p.b))),
    [data],
  );

  // Proveedores reales + (si hace falta) la tarjeta "Sin proveedor".
  const providers = useMemo<ProviderData[]>(() => {
    if (!data) return [];

    const list: ProviderData[] = data.providers.map((p) => ({
      id: p.id,
      name: p.name,
      color: colors[p.id]?.color ?? null,
      colorBruselas: colors[p.id]?.colorBruselas ?? null,
      gradient: colors[p.id]?.gradient ?? null,
      gradientBruselas: colors[p.id]?.gradientBruselas ?? null,
      operators: p.operators,
      leaders: p.leaders,
    }));

    const { operators, leaders } = data.unassigned;
    if (operators.length > 0 || leaders.length > 0) {
      list.push({ id: null, name: "Sin proveedor", operators, leaders });
    }

    return list;
  }, [data, colors]);

  const open = openKey
    ? (providers.find((p) => (p.id ?? NONE) === openKey) ?? null)
    : null;

  // Proveedor que se está editando (si el modal no es "nuevo").
  const editing =
    modal && modal !== "new"
      ? (providers.find((p) => p.id === modal.id) ?? null)
      : null;

  if (isAdmin === false) {
    return (
      <div className="p-6 text-sm opacity-70">
        Esta sección es solo para la coordinadora.
      </div>
    );
  }

  if (loading) {
    return <div className="p-6 text-sm opacity-60">Cargando directorio...</div>;
  }

  if (error || !data) {
    return (
      <div className="p-6 text-sm text-error">
        {error ?? "No se pudo cargar el directorio."}
      </div>
    );
  }

  const editModal =
    modal === "new" || editing ? (
      <ProviderEditModal
        provider={editing ? { ...editing, id: editing.id! } : null}
        onClose={() => setModal(null)}
        onSaved={load}
      />
    ) : null;

  const editFor = (p: ProviderData) =>
    p.id ? () => setModal({ id: p.id! }) : undefined;

  // ── Detalle de un proveedor ──
  if (open) {
    return (
      <>
        <DirectoryProvider
          key={openKey}
          provider={open}
          dismissed={dismissed}
          onBack={() => setOpenKey(null)}
          onChanged={load}
          onEdit={editFor(open)}
        />
        {editModal}
      </>
    );
  }

  // ── Cuadrícula de proveedores ──
  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6">
      <h1 className="text-xl font-bold">Directorio</h1>
      <p className="text-sm opacity-60 mt-1 mb-5">
        Proveedores con sus operadores y guías correo. Entra en uno para
        corregir nombres o fusionar duplicados; con el lápiz cambias su nombre y
        su color.
      </p>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {providers.map((p) => (
          <ProviderCard
            key={p.id ?? NONE}
            provider={p}
            dismissed={dismissed}
            onOpen={() => setOpenKey(p.id ?? NONE)}
            onEdit={editFor(p)}
          />
        ))}
        <AddProviderCard onClick={() => setModal("new")} />
      </div>

      {providers.length === 0 && (
        <p className="text-sm opacity-50 mt-6">Todavía no hay proveedores.</p>
      )}

      {editModal}
    </div>
  );
}
