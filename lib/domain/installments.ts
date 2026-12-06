import { addMonthsISO, monthOf, type ISODate, type ISOMonth } from "./dates";
import {
  findStatementForPurchase,
  nextStatementDue,
  type CardConfig,
  type StatementDates,
} from "./statements";

/** Divide el total en cuotas iguales; los centavos que sobran van en la primera. */
export function splitAmount(totalCents: number, count: number): number[] {
  if (!Number.isInteger(count) || count < 1) throw new Error("Cantidad de cuotas inválida");
  const base = Math.floor(totalCents / count);
  const remainder = totalCents - base * count;
  return Array.from({ length: count }, (_, i) => (i === 0 ? base + remainder : base));
}

export type InstallmentAmountInput =
  | { mode: "total"; totalCents: number; count: number }
  /** Cuotas con interés: se ingresa el valor de cada cuota. */
  | { mode: "installment"; installmentCents: number; count: number };

export function installmentAmounts(input: InstallmentAmountInput): number[] {
  return input.mode === "total"
    ? splitAmount(input.totalCents, input.count)
    : Array.from({ length: input.count }, () => input.installmentCents);
}

export type PlannedInstallment = {
  number: number;
  amountCents: number;
  /** Resumen en el que cae la cuota. */
  period: ISOMonth;
  /** Mes en que cuenta para el consumo (presupuestos). */
  consumptionMonth: ISOMonth;
};

/**
 * Cuotas de una compra: la cuota 1 cae en el resumen de la compra y cada una de
 * las siguientes en el resumen siguiente. Para el consumo, cuenta una cuota por
 * mes empezando por el mes de la compra.
 */
export function planPurchase(
  card: CardConfig,
  known: readonly StatementDates[],
  purchaseDate: ISODate,
  amounts: readonly number[],
): PlannedInstallment[] {
  const first = findStatementForPurchase(card, known, purchaseDate);
  const purchaseMonth = monthOf(purchaseDate);
  return amounts.map((amountCents, i) => ({
    number: i + 1,
    amountCents,
    period: addMonthsISO(first.period, i),
    consumptionMonth: addMonthsISO(purchaseMonth, i),
  }));
}

/**
 * Cuotas en curso ("próxima cuota a pagar: 4 de 12"): genera solo las que faltan,
 * a partir del próximo resumen que vence. Como no hay fecha de compra, el mes
 * de consumo de cada cuota es el del resumen en el que cae.
 */
export function planOngoing(
  card: CardConfig,
  known: readonly StatementDates[],
  today: ISODate,
  ongoing: { installmentCents: number; nextNumber: number; totalCount: number },
): PlannedInstallment[] {
  const { installmentCents, nextNumber, totalCount } = ongoing;
  if (nextNumber < 1 || nextNumber > totalCount) throw new Error("Número de cuota inválido");
  const first = nextStatementDue(card, known, today);
  return Array.from({ length: totalCount - nextNumber + 1 }, (_, i) => {
    const period = addMonthsISO(first.period, i);
    return { number: nextNumber + i, amountCents: installmentCents, period, consumptionMonth: period };
  });
}

export type AssignedInstallment = { id: string; number: number; period: ISOMonth };

/**
 * Después de cambiar fechas de resúmenes: qué cuotas hay que mover de resumen para
 * respetar la regla de asignación. No toca cuotas que estén en resúmenes bloqueados
 * (ya pagados) ni las mueve hacia ellos.
 */
export function planReassignment(
  card: CardConfig,
  known: readonly StatementDates[],
  purchases: ReadonlyArray<{ date: ISODate; installments: readonly AssignedInstallment[] }>,
  lockedPeriods: ReadonlySet<ISOMonth>,
): Array<{ installmentId: string; toPeriod: ISOMonth }> {
  const moves: Array<{ installmentId: string; toPeriod: ISOMonth }> = [];
  for (const purchase of purchases) {
    const first = findStatementForPurchase(card, known, purchase.date);
    for (const installment of purchase.installments) {
      const target = addMonthsISO(first.period, installment.number - 1);
      if (target === installment.period) continue;
      if (lockedPeriods.has(installment.period) || lockedPeriods.has(target)) continue;
      moves.push({ installmentId: installment.id, toPeriod: target });
    }
  }
  return moves;
}
