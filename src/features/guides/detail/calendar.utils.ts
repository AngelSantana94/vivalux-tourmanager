import { pad } from "../../../shared/utils/date";

export function toDateString(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}`;
}

export function parseDateString(dateString: string): Date {
  const [year, month, day] = dateString.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function getMonthRange(year: number, month: number) {
  return {
    from: toDateString(new Date(year, month, 1)),
    to: toDateString(new Date(year, month + 1, 0)),
  };
}

// 42 días (6 semanas, empezando en lunes): incluye días de los meses vecinos.
export function getCalendarDays(year: number, month: number): Date[] {
  const firstDay = new Date(year, month, 1);

  // JS: domingo = 0. Convertimos a lunes = 0.
  const mondayOffset = (firstDay.getDay() + 6) % 7;

  const gridStart = new Date(year, month, 1 - mondayOffset);
  const days: Date[] = [];

  for (let i = 0; i < 42; i++) {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + i);
    days.push(date);
  }

  return days;
}
