export default function ErrorBlock({ message }: { message: string }) {
  return (
    <div className="flex items-center justify-center h-40 px-4">
      <span className="text-sm text-error text-center">{message}</span>
    </div>
  );
}
