export default function LoadingBlock({
  text = "Cargando métricas...",
}: {
  text?: string;
}) {
  return (
    <div className="flex items-center justify-center h-40 gap-3 text-slate-400">
      <span className="loading loading-spinner loading-sm" />
      <span className="text-sm">{text}</span>
    </div>
  );
}
