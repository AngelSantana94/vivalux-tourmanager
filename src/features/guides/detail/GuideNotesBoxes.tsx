import { CalendarCheck, StickyNote } from "lucide-react";
import OrangeBox from "./OrangeBox";
import type { ProfileEditor } from "./useProfileEditor";
import type { Guide } from "./types";

const boxInputClass =
  "w-full rounded-xl bg-white/95 px-3 py-2 text-sm font-medium text-slate-900 placeholder:text-slate-400 outline-none";

// Días fijos y Notas, en cajas naranjas con lápiz.
export default function GuideNotesBoxes({
  guide,
  editor,
  saving,
}: {
  guide: Guide;
  editor: ProfileEditor;
  saving: boolean;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1">
      <OrangeBox
        title="Días fijos"
        icon={<CalendarCheck size={15} />}
        editing={editor.boxEditing === "fixed_days"}
        saving={saving}
        onEdit={() => editor.startBoxEdit("fixed_days")}
        onCancel={editor.cancelBox}
        onSave={() => void editor.saveBox()}
        editor={
          <input
            type="text"
            autoFocus
            className={boxInputClass}
            placeholder="Lunes, Miércoles, Viernes"
            value={editor.boxDraft}
            onChange={(e) => editor.setBoxDraft(e.target.value)}
          />
        }
      >
        {guide.fixed_days?.length ? (
          <div className="flex flex-wrap gap-1.5">
            {guide.fixed_days.map((day) => (
              <span
                key={day}
                className="rounded-full bg-white/20 px-3 py-1 text-sm font-bold"
              >
                {day}
              </span>
            ))}
          </div>
        ) : (
          <span className="text-sm opacity-80">Sin días fijos</span>
        )}
      </OrangeBox>

      <OrangeBox
        title="Notas"
        icon={<StickyNote size={15} />}
        editing={editor.boxEditing === "notes"}
        saving={saving}
        onEdit={() => editor.startBoxEdit("notes")}
        onCancel={editor.cancelBox}
        onSave={() => void editor.saveBox()}
        editor={
          <textarea
            autoFocus
            rows={4}
            className={`${boxInputClass} resize-none`}
            value={editor.boxDraft}
            onChange={(e) => editor.setBoxDraft(e.target.value)}
          />
        }
      >
        {guide.notes ? (
          <p className="max-h-52 overflow-y-auto whitespace-pre-wrap break-words text-sm font-medium leading-relaxed">
            {guide.notes}
          </p>
        ) : (
          <span className="text-sm opacity-80">Sin notas</span>
        )}
      </OrangeBox>
    </div>
  );
}
