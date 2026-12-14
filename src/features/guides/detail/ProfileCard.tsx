import { Loader2, Pencil, Save, X } from "lucide-react";
import Card from "../../../shared/ui/Card";
import AvatarWithBadges from "./AvatarWithBadges";
import ProfileFields from "./ProfileFields";
import RadioControl from "./RadioControl";
import RoleSwitch from "./RoleSwitch";
import type { ProfileEditor } from "./useProfileEditor";
import type { Guide, ProfileRole } from "./types";

const inputClass = "input input-bordered input-sm h-10 w-full rounded-xl";

// Tarjeta principal del perfil: foto con insignias, nombre, rol, radios y
// datos de contacto. Editar / Cancelar / Guardar van arriba a la derecha.
export default function ProfileCard({
  guide,
  editor,
  saving,
  role,
  canEditRole,
  roleSaving,
  roleError,
  onRoleChange,
  onSetRadios,
}: {
  guide: Guide;
  editor: ProfileEditor;
  saving: boolean;
  role: ProfileRole;
  canEditRole: boolean;
  roleSaving: boolean;
  roleError: string | null;
  onRoleChange: (next: ProfileRole) => void;
  onSetRadios: (next: number) => void;
}) {
  const { editing } = editor;
  const radios = guide.radio_quantity ?? 0;

  return (
    <Card className="relative p-5 sm:p-6 lg:col-span-2">
      <div className="absolute right-3 top-3 z-10 flex flex-col items-end gap-2 sm:right-4 sm:top-4">
        <div className="flex items-center gap-2">
          {!editing ? (
            <button
              type="button"
              onClick={editor.startEdit}
              className="btn btn-sm btn-outline rounded-xl"
            >
              <Pencil className="h-4 w-4" />
              <span className="hidden sm:inline">Editar</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={editor.cancelEdit}
                className="btn btn-sm btn-ghost rounded-xl"
                disabled={saving}
              >
                <X className="h-4 w-4" />
                <span className="hidden sm:inline">Cancelar</span>
              </button>

              <button
                type="button"
                onClick={() => void editor.saveProfile()}
                className="btn btn-sm btn-primary rounded-xl"
                disabled={saving}
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                <span className="hidden sm:inline">Guardar</span>
              </button>
            </>
          )}
        </div>

        <div className="hidden sm:block">
          <RadioControl
            quantity={radios}
            saving={saving}
            align="end"
            onChange={onSetRadios}
          />
        </div>
      </div>

      <div
        className={`flex flex-col items-center gap-5 text-center sm:flex-row sm:items-start sm:text-left ${
          editing ? "sm:pr-48" : "sm:pr-28"
        }`}
      >
        {/* Foto de perfil; si no hay (o no carga), la inicial */}
        <AvatarWithBadges
          name={guide.name}
          photoUrl={guide.avatar_url ?? null}
          isAdminRole={role === "admin"}
          radios={radios}
        />

        <div className="flex w-full min-w-0 flex-1 flex-col items-center gap-3 sm:items-start">
          {editing ? (
            <input
              type="text"
              className={`${inputClass} text-lg font-black`}
              value={editor.form.name}
              placeholder="Nombre"
              onChange={(e) => editor.setField("name", e.target.value)}
            />
          ) : (
            <h2 className="max-w-full truncate text-xl font-black tracking-tight sm:text-2xl">
              {guide.name}
            </h2>
          )}

          {/* Guía / Admin */}
          <RoleSwitch
            role={role}
            canEdit={canEditRole}
            saving={roleSaving}
            onChange={onRoleChange}
          />
          {roleError && <p className="text-xs text-error">{roleError}</p>}

          <div className="sm:hidden">
            <RadioControl
              quantity={radios}
              saving={saving}
              align="center"
              onChange={onSetRadios}
            />
          </div>
        </div>
      </div>

      <div className="mt-5 border-t border-base-content/10 pt-5">
        <ProfileFields guide={guide} editor={editor} />
      </div>
    </Card>
  );
}
