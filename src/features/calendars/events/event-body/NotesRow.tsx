import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Maximize2 } from "lucide-react";
import { NOTES_MAX_LINES, ROW_BOX, ROW_LABEL } from "./constants";
import InfoRow from "./InfoRow";
import NotesModal from "./NotesModal";
import { renderNotesText } from "./renderNotesText";

// Fila de notas: muestra como máximo NOTES_MAX_LINES líneas y, si el texto es
// más largo, un icono abajo a la derecha abre el texto completo en un modal.
// En modo edición se comporta como cualquier otra fila (InfoRow).
export default function NotesRow({
  icon,
  iconBg,
  iconColor,
  label,
  value,
  hasValue,
  editing,
  editField,
}: {
  icon: ReactNode;
  iconBg: string;
  iconColor: string;
  label: string;
  value: string;
  hasValue: boolean; // false = es el texto "sin notas", sin recorte ni modal
  editing?: boolean;
  editField?: ReactNode;
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [overflow, setOverflow] = useState(false);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setOverflow(el.scrollHeight > el.clientHeight + 1);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [value, editing]);

  if (editing && editField) {
    return (
      <InfoRow
        icon={icon}
        iconBg={iconBg}
        iconColor={iconColor}
        label={label}
        value={value}
        wrap
        editing
        editField={editField}
      />
    );
  }

  return (
    <>
      <div className={ROW_BOX}>
        <div
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${iconBg} ${iconColor}`}
        >
          {icon}
        </div>

        <span className={ROW_LABEL}>{label}</span>

        <div className="flex-1 min-w-0 pt-2">
          <p
            ref={ref}
            className="text-sm font-medium whitespace-pre-wrap break-words"
            style={
              hasValue
                ? {
                    display: "-webkit-box",
                    WebkitLineClamp: NOTES_MAX_LINES,
                    WebkitBoxOrient: "vertical",
                    overflow: "hidden",
                  }
                : undefined
            }
          >
            {hasValue ? renderNotesText(value) : value}
          </p>

          {overflow && (
            <div className="mt-1.5 flex justify-end">
              <button
                type="button"
                onClick={() => setOpen(true)}
                aria-label="Ver notas completas"
                title="Ver notas completas"
                className="w-8 h-8 rounded-full bg-orange-50 text-orange-600 border border-orange-100 flex items-center justify-center hover:bg-orange-100 active:scale-95 transition"
              >
                <Maximize2 size={14} />
              </button>
            </div>
          )}
        </div>
      </div>

      {open && (
        <NotesModal title={label} text={value} onClose={() => setOpen(false)} />
      )}
    </>
  );
}
