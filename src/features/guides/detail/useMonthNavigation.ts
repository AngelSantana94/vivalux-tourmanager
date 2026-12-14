import { useState } from "react";
import type { CalendarCursor } from "./types";

// Mes que se está viendo. `onNavigate` se llama antes de cambiar de mes (se usa
// para ocultar la burbuja de nota).
export function useMonthNavigation(onNavigate?: () => void) {
  const [calendarDate, setCalendarDate] = useState<CalendarCursor>(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  function goToPreviousMonth() {
    onNavigate?.();
    setCalendarDate((current) =>
      current.month === 0
        ? { year: current.year - 1, month: 11 }
        : { year: current.year, month: current.month - 1 },
    );
  }

  function goToNextMonth() {
    onNavigate?.();
    setCalendarDate((current) =>
      current.month === 11
        ? { year: current.year + 1, month: 0 }
        : { year: current.year, month: current.month + 1 },
    );
  }

  return { calendarDate, goToPreviousMonth, goToNextMonth };
}
