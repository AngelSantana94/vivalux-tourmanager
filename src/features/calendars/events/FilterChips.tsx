import type React from "react";

export function FilterRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="px-5 text-[10px] font-bold uppercase tracking-[0.08em] opacity-40">
        {label}
      </span>
      <div className="flex flex-wrap gap-2 px-5">{children}</div>
    </div>
  );
}

export function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={[
        "cursor-pointer flex items-center gap-1.5 h-8 px-3 rounded-full text-[13px] font-semibold border transition",
        active
          ? "bg-base-content text-base-100 border-base-content"
          : "border-base-content/15 hover:bg-base-content/5",
      ].join(" ")}
    >
      {children}
    </button>
  );
}
