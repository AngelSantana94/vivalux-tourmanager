import { useState } from "react";
import { splitList } from "./helpers";
import type { BoxField, Guide, GuidePatch } from "./types";

export interface ProfileForm {
  name: string;
  email: string;
  city: string;
  phone: string;
  languages: string;
}

const EMPTY_FORM: ProfileForm = {
  name: "",
  email: "",
  city: "",
  phone: "",
  languages: "",
};

const toForm = (g: Guide): ProfileForm => ({
  name: g.name ?? "",
  email: g.email ?? "",
  city: g.city ?? "",
  phone: g.phone ?? "",
  languages: g.languages?.join(", ") ?? "",
});

export type ProfileEditor = ReturnType<typeof useProfileEditor>;

// Edición del bloque principal (nombre, email, teléfono, ciudad, idiomas) y
// de las cajas naranjas (Días fijos / Notas, una a la vez).
export function useProfileEditor(
  guide: Guide | null,
  updateGuide: (patch: GuidePatch) => Promise<boolean>,
) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<ProfileForm>(EMPTY_FORM);

  const [boxEditing, setBoxEditing] = useState<BoxField | null>(null);
  const [boxDraft, setBoxDraft] = useState("");

  function setField(field: keyof ProfileForm, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function startEdit() {
    if (guide) setForm(toForm(guide));
    setEditing(true);
  }

  function cancelEdit() {
    if (guide) setForm(toForm(guide));
    setEditing(false);
  }

  async function saveProfile() {
    const languages = splitList(form.languages);

    const ok = await updateGuide({
      name: form.name.trim(),
      email: form.email.trim() || null,
      city: form.city.trim() || null,
      phone: form.phone.trim() || null,
      languages: languages.length ? languages : null,
    });

    if (ok) setEditing(false);
  }

  function startBoxEdit(field: BoxField) {
    if (!guide) return;
    setBoxDraft(
      field === "fixed_days"
        ? (guide.fixed_days?.join(", ") ?? "")
        : (guide.notes ?? ""),
    );
    setBoxEditing(field);
  }

  async function saveBox() {
    if (!boxEditing) return;

    const ok =
      boxEditing === "fixed_days"
        ? await updateGuide({
            fixed_days: splitList(boxDraft).length ? splitList(boxDraft) : null,
          })
        : await updateGuide({ notes: boxDraft.trim() || null });

    if (ok) setBoxEditing(null);
  }

  return {
    editing,
    form,
    setField,
    startEdit,
    cancelEdit,
    saveProfile,
    boxEditing,
    boxDraft,
    setBoxDraft,
    startBoxEdit,
    cancelBox: () => setBoxEditing(null),
    saveBox,
  };
}
