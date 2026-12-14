import { useEffect, useState } from "react";

// Círculo con la foto del guía o, si no tiene, su inicial.
export default function GuideBubble({ name, url }: { name: string; url?: string | null }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [url]);

  return (
    <span className="w-5 h-5 rounded-full overflow-hidden shrink-0 flex items-center justify-center bg-white/25 ring-1 ring-white/40 text-[10px] font-bold leading-none">
      {url && !broken ? (
        <img
          src={url}
          alt=""
          className="w-full h-full object-cover"
          onError={() => setBroken(true)}
        />
      ) : (
        name.trim().charAt(0).toUpperCase()
      )}
    </span>
  );
}
