import { useTranslation } from "react-i18next";

// ─── REJILLA DE FOTOS (miniaturas que abren la imagen completa) ─────────────
export default function PhotoGrid({ urls }: { urls: string[] }) {
  const { t } = useTranslation("eventBody");

  if (urls.length === 0) {
    return (
      <span className="text-xs font-semibold text-warning">
        {t("photos.none")}
      </span>
    );
  }

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
      {urls.map((url) => (
        <a
          key={url}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="block aspect-[4/3] overflow-hidden rounded-xl border border-base-content/10 bg-base-200"
        >
          {/\.pdf($|\?)/i.test(url) ? (
            <div className="w-full h-full flex items-center justify-center text-xs font-semibold opacity-60">
              PDF
            </div>
          ) : (
            <img
              src={url}
              alt=""
              loading="lazy"
              className="w-full h-full object-cover hover:scale-[1.03] transition-transform"
            />
          )}
        </a>
      ))}
    </div>
  );
}
