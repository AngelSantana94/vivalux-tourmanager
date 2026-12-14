import { MapPin, Mail, Phone } from "lucide-react";
import WhatsAppIcon from "../../../shared/ui/WhatsAppIcon";
import { formatPhoneForWhatsApp } from "./helpers";
import InfoLine from "./InfoLine";
import LanguageChip from "./LanguageChip";
import type { ProfileEditor } from "./useProfileEditor";
import type { Guide } from "./types";

const inputClass = "input input-bordered input-sm h-10 w-full rounded-xl";

// Datos de contacto: formulario en edición, filas de lectura si no.
export default function ProfileFields({
  guide,
  editor,
}: {
  guide: Guide;
  editor: ProfileEditor;
}) {
  const { form, setField } = editor;

  if (editor.editing) {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-base-content/60">Email</span>
          <input
            type="email"
            className={inputClass}
            value={form.email}
            onChange={(e) => setField("email", e.target.value)}
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-base-content/60">
            Teléfono
          </span>
          <input
            type="text"
            className={inputClass}
            value={form.phone}
            onChange={(e) => setField("phone", e.target.value)}
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-base-content/60">
            Ciudad
          </span>
          <input
            type="text"
            className={inputClass}
            value={form.city}
            onChange={(e) => setField("city", e.target.value)}
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-base-content/60">
            Idiomas (separados por coma)
          </span>
          <input
            type="text"
            className={inputClass}
            placeholder="Español, Inglés, Francés"
            value={form.languages}
            onChange={(e) => setField("languages", e.target.value)}
          />
        </label>
      </div>
    );
  }

  const whatsappPhone = formatPhoneForWhatsApp(guide.phone);

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <InfoLine
        icon={<Mail size={16} />}
        tint="bg-sky-100 text-sky-600"
        label="Email"
      >
        <span className="block truncate">{guide.email || "—"}</span>
      </InfoLine>

      <InfoLine
        icon={<Phone size={16} />}
        tint="bg-emerald-100 text-emerald-600"
        label="Teléfono"
      >
        {guide.phone ? (
          whatsappPhone ? (
            <a
              href={`https://wa.me/${whatsappPhone}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 transition-colors hover:text-success"
            >
              <span className="inline-flex text-success">
                <WhatsAppIcon size={16} />
              </span>
              <span>{guide.phone}</span>
            </a>
          ) : (
            guide.phone
          )
        ) : (
          <span className="text-base-content/40">Sin teléfono</span>
        )}
      </InfoLine>

      <InfoLine
        icon={<MapPin size={16} />}
        tint="bg-pink-100 text-pink-600"
        label="Ciudad"
      >
        {guide.city || "—"}
      </InfoLine>

      <InfoLine
        icon={<span className="text-base leading-none">🌐</span>}
        tint="bg-violet-100 text-violet-600"
        label="Idiomas"
      >
        {guide.languages?.length ? (
          <div className="mt-1 flex flex-wrap gap-1.5">
            {guide.languages.map((language) => (
              <LanguageChip key={language} language={language} />
            ))}
          </div>
        ) : (
          "—"
        )}
      </InfoLine>
    </div>
  );
}
