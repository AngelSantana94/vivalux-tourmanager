import { useState } from "react";
import { MapPin } from "lucide-react";
import LanguageFlag, { hasLanguageFlag } from "../../../shared/ui/LanguageFlag";
import { canonicalLanguage } from "../../../shared/utils/languageNames";
import type { PickerGuide } from "./guidePicker";

export default function GuideOption({
  guide,
  photo,
  onClick,
}: {
  guide: PickerGuide;
  photo: string | null;
  onClick: () => void;
}) {
  const [broken, setBroken] = useState(false);
  // Idiomas normalizados y sin repetir ("Holandés" + "Neerlandés" = uno).
  const langs = (() => {
    const seen = new Map<string, { label: string; flag: string }>();
    for (const raw of guide.languages ?? []) {
      const c = canonicalLanguage(raw);
      if (c.key && !seen.has(c.key))
        seen.set(c.key, {
          label: c.label,
          flag: hasLanguageFlag(raw) ? raw : c.label,
        });
    }
    return [...seen.values()];
  })();

  return (
    <button
      onClick={onClick}
      className="cursor-pointer w-full text-left flex items-start gap-3 rounded-2xl border border-base-content/10 p-3 hover:border-primary/40 hover:shadow-md active:scale-[0.99] transition"
    >
      <span className="w-11 h-11 rounded-full overflow-hidden shrink-0 flex items-center justify-center bg-indigo-50 text-indigo-600 text-base font-bold ring-1 ring-black/5">
        {photo && !broken ? (
          <img
            src={photo}
            alt=""
            className="w-full h-full object-cover"
            onError={() => setBroken(true)}
          />
        ) : (
          guide.name.trim().charAt(0).toUpperCase()
        )}
      </span>

      <span className="flex-1 min-w-0 flex flex-col gap-0.5">
        <span className="text-sm font-bold truncate">{guide.name}</span>
        <span className="text-xs opacity-55 truncate">
          {guide.email || "Sin email"}
        </span>

        {(langs.length > 0 || guide.city) && (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5">
            {langs.length > 0 && (
              <span className="flex items-center gap-1.5 min-w-0">
                <span className="flex -space-x-1">
                  {langs.slice(0, 4).map(
                    (l) =>
                      hasLanguageFlag(l.flag) && (
                        <span
                          key={l.label}
                          className="w-4 h-4 rounded-full overflow-hidden flex border border-base-100 ring-1 ring-black/10"
                        >
                          <LanguageFlag
                            language={l.flag}
                            className="w-full h-full"
                            cover
                            max={1}
                          />
                        </span>
                      ),
                  )}
                </span>
                <span className="text-[11px] font-medium opacity-65 truncate">
                  {langs.map((l) => l.label).join(" · ")}
                </span>
              </span>
            )}
            {guide.city && (
              <span className="flex items-center gap-1 text-[11px] font-medium opacity-55 shrink-0">
                <MapPin size={11} />
                {guide.city}
              </span>
            )}
          </span>
        )}
      </span>
    </button>
  );
}
