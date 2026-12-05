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
