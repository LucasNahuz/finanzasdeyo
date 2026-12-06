import { format, parse } from "date-fns";
import { es } from "date-fns/locale";

/** Fecha de negocio sin hora, en formato ISO `yyyy-MM-dd`. */
export type ISODate = string;

export const APP_TIME_ZONE = "America/Argentina/Buenos_Aires";

const isoInBuenosAires = new Intl.DateTimeFormat("en-CA", {
  timeZone: APP_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * "Hoy" en Buenos Aires, sin importar la zona horaria del servidor
 * (Vercel corre en UTC: a las 22 h de Argentina ya es "mañana" en UTC).
 */
export function todayInBuenosAires(now: Date = new Date()): ISODate {
  return isoInBuenosAires.format(now);
}

/** Convierte una fecha ISO a un Date local a medianoche (solo para formatear o hacer cuentas). */
export function parseISODate(date: ISODate): Date {
  return parse(date, "yyyy-MM-dd", new Date(2000, 0, 1));
}

export function toISODate(date: Date): ISODate {
  return format(date, "yyyy-MM-dd");
}

/** "sábado 5 de diciembre" */
export function formatLongDate(date: ISODate): string {
  return format(parseISODate(date), "EEEE d 'de' MMMM", { locale: es });
}

export function addDaysISO(date: ISODate, days: number): ISODate {
  const d = parseISODate(date);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

/** Mes de negocio en formato `yyyy-MM`. */
export type ISOMonth = string;

export function monthOf(date: ISODate): ISOMonth {
  return date.slice(0, 7);
}

export function isISOMonth(value: string): value is ISOMonth {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function isISODate(value: string): value is ISODate {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = parseISODate(value);
  return !Number.isNaN(parsed.getTime()) && toISODate(parsed) === value;
}

/** Primer día del mes y primer día del mes siguiente (rango semiabierto). */
export function monthRange(month: ISOMonth): { start: ISODate; endExclusive: ISODate } {
  return { start: `${month}-01`, endExclusive: `${addMonthsISO(month, 1)}-01` };
}

export function addMonthsISO(month: ISOMonth, delta: number): ISOMonth {
  const [y = 0, m = 1] = month.split("-").map(Number);
  const index = y * 12 + (m - 1) + delta;
  const year = Math.floor(index / 12);
  return `${year}-${String(index - year * 12 + 1).padStart(2, "0")}`;
}

/** "diciembre 2026" */
export function formatMonth(month: ISOMonth): string {
  return format(parseISODate(`${month}-01`), "MMMM yyyy", { locale: es });
}

/** "Hoy", "Ayer" o "viernes 4 de diciembre". */
export function formatDayLabel(date: ISODate, today: ISODate): string {
  if (date === today) return "Hoy";
  if (date === addDaysISO(today, -1)) return "Ayer";
  const sameYear = date.slice(0, 4) === today.slice(0, 4);
  return format(parseISODate(date), sameYear ? "EEEE d 'de' MMMM" : "EEEE d 'de' MMMM 'de' yyyy", {
    locale: es,
  });
}

/** "5 ene" (o "5 ene 2028" si no es del año de referencia). */
export function formatShortDate(date: ISODate, referenceYear?: string): string {
  const sameYear = referenceYear === undefined || date.slice(0, 4) === referenceYear;
  return format(parseISODate(date), sameYear ? "d MMM" : "d MMM yyyy", { locale: es });
}
