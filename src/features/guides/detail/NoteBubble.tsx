// Burbuja con el texto de la nota de un día (solo escritorio).
export default function NoteBubble({
  text,
  x,
  y,
  show,
}: {
  text: string;
  x: number;
  y: number;
  show: boolean;
}) {
  return (
    <div
      aria-hidden
      style={{ left: x, top: y }}
      className={[
        "pointer-events-none fixed z-50 hidden -translate-x-1/2 -translate-y-full pb-2.5 md:block",
        "transition-all duration-200 ease-out",
        show ? "opacity-100 mt-0" : "opacity-0 mt-1.5",
      ].join(" ")}
    >
      <div className="relative max-w-[16rem] whitespace-pre-wrap break-words rounded-2xl border border-sky-200 bg-white px-3 py-2 text-xs leading-snug text-gray-700 shadow-xl">
        {text}
        <span className="absolute -bottom-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-b border-r border-sky-200 bg-white" />
      </div>
    </div>
  );
}
