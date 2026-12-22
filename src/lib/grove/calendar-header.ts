import { format } from "date-fns";

/** Overall calendar heading: always the viewed month and four-digit year. */
export function calendarHeaderTitle(focus: Date): string {
  return format(focus, "MMMM yyyy");
}

/** Day information panel heading for the selected date. */
export function dayInfoTitle(date: Date): string {
  return format(date, "EEEE, MMM d");
}
