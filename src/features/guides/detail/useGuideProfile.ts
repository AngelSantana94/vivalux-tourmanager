import { useCallback, useEffect, useState } from "react";
import {
  fetchGuideWithProfile,
  updateGuideRow,
  updateProfileRole,
} from "../services/guideDetail.adapter";
import type { Guide, GuidePatch, ProfileRole } from "../types";

const messageOf = (err: unknown) => (err instanceof Error ? err.message : "");

// Guía + rol del perfil, y las acciones que los modifican.
export function useGuideProfile(guideId: string, isAdmin: boolean) {
  const [guide, setGuide] = useState<Guide | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [role, setRole] = useState<ProfileRole>("guide");
  const [roleSaving, setRoleSaving] = useState(false);
  const [roleError, setRoleError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setRoleError(null);

    try {
      const { guide: loaded, role: loadedRole } =
        await fetchGuideWithProfile(guideId);
      setRole(loadedRole);
      setGuide(loaded);
    } catch (err) {
      console.error("Error cargando guía:", err);
      setError("No se pudo cargar la información del guía.");
    }

    setLoading(false);
  }, [guideId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function updateGuide(patch: GuidePatch): Promise<boolean> {
    if (!guide) return false;

    setSaving(true);
    setError(null);

    try {
      const updated = await updateGuideRow(guide.id, patch);
      // Se conserva la foto del perfil, que no viene de guides.
      setGuide({ ...updated, avatar_url: guide.avatar_url });
      return true;
    } catch (err) {
      console.error("Error actualizando guía:", messageOf(err));
      setError(`No se pudo guardar la información: ${messageOf(err)}`);
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function changeRole(nextRole: ProfileRole) {
    if (!guide?.user_id || !isAdmin || roleSaving || nextRole === role) return;

    const previousRole = role;

    setRoleSaving(true);
    setRoleError(null);
    setRole(nextRole);

    try {
      await updateProfileRole(guide.user_id, nextRole);
    } catch (err) {
      console.error("Error actualizando rol:", messageOf(err));
      setRole(previousRole);
      setRoleError(`No se pudo cambiar el rol: ${messageOf(err)}`);
    }

    setRoleSaving(false);
  }

  async function setRadios(next: number) {
    const value = Math.min(99, Math.max(0, Math.round(next)));
    await updateGuide({ radio_quantity: value });
  }

  return {
    guide,
    loading,
    saving,
    error,
    setError,
    role,
    roleSaving,
    roleError,
    updateGuide,
    changeRole,
    setRadios,
  };
}
