// Listas del formulario y "buscar o crear" de proveedor, operador y tour leader.
import { useEffect, useState } from "react";
import {
  createLeader,
  createOperator,
  createProvider,
} from "../../../../shared/domain/tours";
import { fetchFormLists } from "../../services/quickCreate.adapter";
import type {
  RefItem,
  TourLeaderItem,
  TourLink,
} from "../../services/quickCreate.types";
import { norm } from "./helpers";

export function useTourLists(open: boolean) {
  const [providers, setProviders] = useState<RefItem[]>([]);
  const [operators, setOperators] = useState<RefItem[]>([]);
  const [leaders, setLeaders] = useState<TourLeaderItem[]>([]);
  const [tourLinks, setTourLinks] = useState<TourLink[]>([]);

  const [loadingLists, setLoadingLists] = useState(false);

  useEffect(() => {
    if (!open) return;

    async function loadLists() {
      setLoadingLists(true);

      try {
        const lists = await fetchFormLists();

        setProviders(lists.providers);
        setOperators(lists.operators);
        setLeaders(lists.leaders);
        setTourLinks(lists.links);
      } catch (error) {
        console.error("Error cargando datos del formulario:", error);
      } finally {
        setLoadingLists(false);
      }
    }

    loadLists();
  }, [open]);

  // ─── BUSCAR O CREAR (vía RPC de Directorio) ────────────────────────────────
  // Las tablas de referencia no tienen política de INSERT: se crean con las
  // RPC admin_add_* (SECURITY DEFINER, comprueban is_admin() y duplicados/alias
  // en el servidor). Si el nombre ya existe en la lista cargada se reutiliza
  // su id sin llamar a la RPC.

  async function findOrCreateProvider(name: string) {
    const cleanName = name.trim();

    if (!cleanName) return null;

    const existing = providers.find(
      (item) => norm(item.name) === norm(cleanName),
    );

    if (existing) return existing.id;

    let id: string;
    try {
      id = await createProvider(cleanName);
    } catch (error) {
      throw new Error(
        `Error creando proveedor: ${error instanceof Error ? error.message : "desconocido"}`,
      );
    }

    setProviders((current) =>
      [...current, { id, name: cleanName }].sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    );

    return id;
  }

  // Un operador nuevo queda vinculado al proveedor elegido (como en Directorio).
  async function findOrCreateOperator(name: string, providerId: string | null) {
    const cleanName = name.trim();

    if (!cleanName) return null;

    const existing = operators.find(
      (item) => norm(item.name) === norm(cleanName),
    );

    if (existing) return existing.id;

    let id: string;
    try {
      id = await createOperator(cleanName, providerId);
    } catch (error) {
      throw new Error(
        `Error creando operador: ${error instanceof Error ? error.message : "desconocido"}`,
      );
    }

    setOperators((current) =>
      [...current, { id, name: cleanName }].sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    );

    return id;
  }

  // Un guía correo nuevo queda vinculado al operador elegido (como en Directorio).
  async function findOrCreateLeader(
    name: string,
    phone: string,
    operatorId: string | null,
  ) {
    const cleanName = name.trim();

    if (!cleanName) {
      return {
        id: null,
        phone: phone.trim() || null,
      };
    }

    const existing = leaders.find(
      (item) => norm(item.name) === norm(cleanName),
    );

    if (existing) {
      return {
        id: existing.id,
        phone: phone.trim() || existing.phone || null,
      };
    }

    const cleanPhone = phone.trim();

    let id: string;
    try {
      id = await createLeader(cleanName, cleanPhone, operatorId);
    } catch (error) {
      throw new Error(
        `Error creando tour leader: ${error instanceof Error ? error.message : "desconocido"}`,
      );
    }

    setLeaders((current) =>
      [...current, { id, name: cleanName, phone: cleanPhone || null }].sort(
        (a, b) => a.name.localeCompare(b.name),
      ),
    );

    return {
      id,
      phone: cleanPhone || null,
    };
  }

  return {
    providers,
    operators,
    leaders,
    tourLinks,
    loadingLists,
    findOrCreateProvider,
    findOrCreateOperator,
    findOrCreateLeader,
  };
}

export type TourLists = ReturnType<typeof useTourLists>;
