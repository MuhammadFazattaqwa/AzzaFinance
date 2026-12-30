import { addDays } from "@/lib/formatting";

// Yesterday's sales are often reconciled this morning. Returns cannot become
// available before they are recorded, or on the original day of sale.
export function nextDayReturnDate(salesDate: string, recordedDate: string) {
  const nextDay = addDays(salesDate, 1);
  return nextDay > recordedDate ? nextDay : recordedDate;
}
