import { useTranslation } from "react-i18next";
import type { AssignmentStatus } from "../../../../shared/domain/tours";

// ─── INSIGNIA DE ESTADO DE CONFIRMACIÓN ─────────────────────────────────────
export default function StatusBadge({ status }: { status: AssignmentStatus }) {
  const { t } = useTranslation("eventBody");
  const map = {
    pending: ["badge-warning", "pending"],
    accepted: ["badge-success", "accepted"],
    rejected: ["badge-error", "rejected"],
    cancelled: ["badge-ghost", "cancelled"],
  } as const;
  const [cls, key] = map[status];
  return (
    <span className={`badge badge-sm ${cls} shrink-0`}>
      {t(`status.${key}`)}
    </span>
  );
}
