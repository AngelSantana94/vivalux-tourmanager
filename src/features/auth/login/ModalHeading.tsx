export default function ModalHeading({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="mb-4 pr-8">
      <h3 className="font-serif italic text-xl text-gray-800 font-normal">
        {title}
      </h3>
      {subtitle && <p className="text-[11px] text-gray-500 mt-1">{subtitle}</p>}
    </div>
  );
}
