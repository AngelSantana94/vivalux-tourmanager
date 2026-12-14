import { Plus, Trash2 } from "lucide-react";
import { relDay } from "../dates";
import type { ConversationRow } from "../services/assistant.adapter";

interface Props {
  conversations: ConversationRow[];
  currentId: string | null;
  onNew: () => void;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}

// Lista de conversaciones guardadas; cubre el panel de Mila por debajo de la cabecera.
export default function HistoryPanel({
  conversations,
  currentId,
  onNew,
  onOpen,
  onDelete,
}: Props) {
  return (
    <div className="absolute inset-x-0 bottom-0 top-14 z-20 bg-base-100 flex flex-col">
      <div className="flex items-center justify-between px-4 py-3 border-b border-base-content/10">
        <span className="text-sm font-bold">Historial</span>
        <button onClick={onNew} className="btn btn-xs btn-neutral gap-1">
          <Plus size={12} /> Nueva
        </button>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto p-2 flex flex-col gap-1">
        {conversations.length === 0 && (
          <p className="text-xs opacity-50 text-center py-10">
            Aún no hay conversaciones guardadas.
          </p>
        )}
        {conversations.map((c) => (
          <div
            key={c.id}
            className={`group flex items-center gap-2 rounded-xl px-3 py-2.5 cursor-pointer hover:bg-base-200 ${c.id === currentId ? "bg-base-200" : ""}`}
            onClick={() => onOpen(c.id)}
          >
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-medium truncate">
                {c.title}
              </span>
              <span className="block text-[10px] opacity-50">
                {relDay(c.updated_at)}
              </span>
            </span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDelete(c.id);
              }}
              className="btn btn-ghost btn-circle btn-xs opacity-60 hover:opacity-100"
              aria-label="Borrar conversación"
            >
              <Trash2 size={13} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
