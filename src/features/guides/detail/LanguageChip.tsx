import { useState } from "react";
import { LANGUAGE_FLAG_CODES } from "./constants";

// Las banderas se cargan de flagcdn.com; si prefieres tenerlas en local,
// cambia FLAG_URL por tus propias imágenes.
const FLAG_URL = (code: string, width: 40 | 80) =>
  `https://flagcdn.com/w${width}/${code}.png`;

function flagCodeFor(language: string): string | null {
  const key = language
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return LANGUAGE_FLAG_CODES[key] ?? null;
}

export default function LanguageChip({ language }: { language: string }) {
  const code = flagCodeFor(language);
  const [broken, setBroken] = useState(false);

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-base-content/10 bg-base-200/60 py-1 pl-1.5 pr-3 text-xs font-semibold">
      {code && !broken && (
        <img
          src={FLAG_URL(code, 40)}
          srcSet={`${FLAG_URL(code, 80)} 2x`}
          alt=""
          className="h-4 w-4 shrink-0 rounded-full object-cover"
          onError={() => setBroken(true)}
        />
      )}
      {!code || broken ? <span className="pl-1.5" /> : null}
      {language}
    </span>
  );
}
