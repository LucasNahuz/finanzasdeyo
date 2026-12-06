import { addMonthsISO, type ISODate, type ISOMonth } from "./dates";
import { dayInMonth } from "./statements";

export type BillFrequency = "monthly" | "bimonthly" | "yearly";

export const FREQUENCY_MONTHS: Record<BillFrequency, number> = {
  monthly: 1,
  bimonthly: 2,
  yearly: 12,
};

export type BillSchedule = {
  frequency: BillFrequency;
  /** Primer mes en que vence. */
  anchorMonth: ISOMonth;
  dueDay: number;
};

function monthIndex(month: ISOMonth): number {
  const [y = 0, m = 1] = month.split("-").map(Number);
  return y * 12 + (m - 1);
}

/** ¿El gasto fijo vence en ese mes? */
export function billOccursIn(bill: BillSchedule, month: ISOMonth): boolean {
  const diff = monthIndex(month) - monthIndex(bill.anchorMonth);
  return diff >= 0 && diff % FREQUENCY_MONTHS[bill.frequency] === 0;
}

/** Vencimientos del gasto fijo entre dos meses (inclusive). */
export function billOccurrences(
  bill: BillSchedule,
  fromMonth: ISOMonth,
  toMonth: ISOMonth,
): Array<{ period: ISOMonth; dueDate: ISODate }> {
  const result: Array<{ period: ISOMonth; dueDate: ISODate }> = [];
  for (let month = fromMonth; month <= toMonth; month = addMonthsISO(month, 1)) {
    if (billOccursIn(bill, month)) {
      result.push({ period: month, dueDate: dayInMonth(month, bill.dueDay) });
    }
  }
  return result;
}

export type OccurrenceStatus = "pending" | "overdue" | "paid" | "skipped";

/** Estado de una obligación: pagada si tiene un movimiento asociado; vencida si pasó la fecha. */
export function occurrenceStatus(
  occurrence: { dueDate: ISODate; skipped: boolean; paid: boolean },
  today: ISODate,
): OccurrenceStatus {
  if (occurrence.paid) return "paid";
  if (occurrence.skipped) return "skipped";
  return occurrence.dueDate < today ? "overdue" : "pending";
}

/** % de aumento de un ajuste de alquiler, con un decimal (ej. 38.5). */
export function adjustmentPercent(previousCents: number, newCents: number): number {
  if (previousCents <= 0) return 0;
  return Math.round(((newCents - previousCents) / previousCents) * 1000) / 10;
}

/** Suma meses a una fecha manteniendo el día (o el último día del mes si no existe). */
export function addMonthsToDate(date: ISODate, months: number): ISODate {
  return dayInMonth(addMonthsISO(date.slice(0, 7), months), Number(date.slice(8, 10)));
}

/** Fin del contrato: el día anterior a cumplirse la duración. */
export function contractEndDate(startDate: ISODate, durationMonths: number): ISODate {
  const end = new Date(`${addMonthsToDate(startDate, durationMonths)}T12:00:00Z`);
  end.setUTCDate(end.getUTCDate() - 1);
  return end.toISOString().slice(0, 10);
}

/** Primera fecha de ajuste posterior a `today`, contando de a `everyMonths` desde el inicio. */
export function nextAdjustmentDate(
  startDate: ISODate,
  everyMonths: number,
  today: ISODate,
): ISODate {
  let next = addMonthsToDate(startDate, everyMonths);
  for (let i = 2; next <= today && i < 600; i++) next = addMonthsToDate(startDate, everyMonths * i);
  return next;
}
