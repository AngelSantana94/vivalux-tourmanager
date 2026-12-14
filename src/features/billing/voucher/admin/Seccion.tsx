export default function Seccion({
  titulo,
  children,
}: {
  titulo: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xs font-black uppercase tracking-widest opacity-60">
        {titulo}
      </h2>

      {children}
    </section>
  );
}
