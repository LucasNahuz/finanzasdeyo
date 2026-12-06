import {
  addMonthsISO,
  monthOf,
  parseISODate,
  type ISODate,
  type ISOMonth,
} from "./dates";

export type CardConfig = {
  closingDay: number;
  dueDay: number;
  /** Solo tarjetas de terceros: día en que acordé pagarle al titular. */
  agreedPaymentDay?: number | null;
};

/** Fechas de un resumen. `period` es el mes al que pertenece (normalmente, el del cierre). */
export type StatementDates = {
  period: ISOMonth;
  closingDate: ISODate;
  dueDate: ISODate;
};

/** El día pedido dentro del mes; si no existe (31 en febrero), el último día del mes. */
export function dayInMonth(month: ISOMonth, day: number): ISODate {
  const lastDay = parseISODate(`${addMonthsISO(month, 1)}-01`);
  lastDay.setDate(0);
  const clamped = Math.min(day, lastDay.getDate());
  return `${month}-${String(clamped).padStart(2, "0")}`;
}

/** Primera fecha con ese día del mes que sea estrictamente posterior a `after`. */
export function firstDayAfter(after: ISODate, day: number): ISODate {
  const sameMonth = dayInMonth(monthOf(after), day);
  return sameMonth > after ? sameMonth : dayInMonth(addMonthsISO(monthOf(after), 1), day);
}

/** Fechas que salen de los días configurados en la tarjeta. */
export function defaultStatementDates(card: CardConfig, period: ISOMonth): StatementDates {
  const closingDate = dayInMonth(period, card.closingDay);
  return { period, closingDate, dueDate: firstDayAfter(closingDate, card.dueDay) };
}

function indexByPeriod<T extends StatementDates>(known: readonly T[]): Map<ISOMonth, T> {
  return new Map(known.map((statement) => [statement.period, statement]));
}

/** El resumen real si ya existe (puede tener fechas editadas); si no, el calculado. */
export function resolveStatement(
  card: CardConfig,
  known: readonly StatementDates[],
  period: ISOMonth,
): StatementDates {
  return indexByPeriod(known).get(period) ?? defaultStatementDates(card, period);
}

/** `count` resúmenes consecutivos a partir de `fromPeriod`. */
export function statementSequence(
  card: CardConfig,
  known: readonly StatementDates[],
  fromPeriod: ISOMonth,
  count: number,
): StatementDates[] {
  const index = indexByPeriod(known);
  return Array.from({ length: count }, (_, i) => {
    const period = addMonthsISO(fromPeriod, i);
    return index.get(period) ?? defaultStatementDates(card, period);
  });
}

/**
 * Regla de asignación: una compra va al primer resumen cuyo cierre sea igual
 * o posterior a la fecha de compra. Respeta las fechas editadas a mano.
 */
export function findStatementForPurchase(
  card: CardConfig,
  known: readonly StatementDates[],
  purchaseDate: ISODate,
): StatementDates {
  // Arrancamos dos meses antes por si un cierre editado se corrió de mes.
  const candidates = statementSequence(card, known, addMonthsISO(monthOf(purchaseDate), -2), 6);
  const found = candidates.find((statement) => statement.closingDate >= purchaseDate);
  if (!found) throw new Error(`No hay resumen para la compra del ${purchaseDate}`);
  return found;
}

/** El próximo resumen que vence: el primero con vencimiento hoy o más adelante. */
export function nextStatementDue(
  card: CardConfig,
  known: readonly StatementDates[],
  today: ISODate,
): StatementDates {
  const candidates = statementSequence(card, known, addMonthsISO(monthOf(today), -3), 8);
  const found = candidates.find((statement) => statement.dueDate >= today);
  if (!found) throw new Error(`No hay resumen que venza después del ${today}`);
  return found;
}

/**
 * Cuándo sale la plata por un resumen: el vencimiento, o el día acordado con
 * el titular (primera fecha con ese día después del cierre) si la tarjeta lo tiene.
 */
export function statementPayDate(card: CardConfig, statement: StatementDates): ISODate {
  return card.agreedPaymentDay
    ? firstDayAfter(statement.closingDate, card.agreedPaymentDay)
    : statement.dueDate;
}

/** Valida fechas editadas a mano contra los resúmenes vecinos. Devuelve el error o null. */
export function validateEditedDates(
  edited: StatementDates,
  previous: StatementDates | undefined,
  next: StatementDates | undefined,
): string | null {
  if (edited.dueDate <= edited.closingDate) {
    return "El vencimiento tiene que ser posterior al cierre.";
  }
  if (previous && edited.closingDate <= previous.closingDate) {
    return "El cierre tiene que ser posterior al cierre del resumen anterior.";
  }
  if (next && edited.closingDate >= next.closingDate) {
    return "El cierre tiene que ser anterior al cierre del resumen siguiente.";
  }
  return null;
}
