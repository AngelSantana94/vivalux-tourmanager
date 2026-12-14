export default function ErrorBox({ message }: { message: string }) {
  return (
    <div className="bg-red-50 border border-red-200 text-red-600 text-xs rounded-xl p-3 mt-3">
      {message}
    </div>
  );
}
