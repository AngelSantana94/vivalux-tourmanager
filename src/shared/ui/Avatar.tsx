import { useEffect, useState } from "react";

// Avatar: foto o, si no hay (o no carga), la inicial.
export default function Avatar({
  profile,
  size = 96,
  compact = false,
}: {
  profile: { name: string; photoUrl: string | null };
  size?: number;
  // compact: sin aro ni sombra, para usarlo pequeño dentro de listas.
  compact?: boolean;
}) {
  const [broken, setBroken] = useState(false);
  // Si cambia la foto, se vuelve a intentar cargarla.
  useEffect(() => {
    setBroken(false);
  }, [profile.photoUrl]);
  const initial = profile.name.trim().charAt(0).toUpperCase() || "?";
  const showPhoto = profile.photoUrl && !broken;

  return (
    <div
      className={`rounded-full overflow-hidden flex items-center justify-center shrink-0 text-white font-black ${
        compact ? "" : "shadow-lg ring-4 ring-white"
      }`}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.42,
        background: "linear-gradient(135deg, #ff6b35, #f59e0b)",
      }}
    >
      {showPhoto ? (
        <img
          src={profile.photoUrl!}
          alt={profile.name}
          className="w-full h-full object-cover"
          onError={() => setBroken(true)}
        />
      ) : (
        initial
      )}
    </div>
  );
}
