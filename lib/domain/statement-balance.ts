import { monthOf, type ISODate, type ISOMonth } from "./dates";
import type { StatementDates } from "./statements";

export type StatementInput = StatementDates & {
  id: string;
  /** Cuándo sale la plata (vencimiento o día acordado con el titular). */
  payDate: ISODate;
  /** Suma de las cuotas que caen en este resumen. */
  installmentsCents: number;
  /** Otros cargos: intereses, impuestos, sellos, comisiones. */
  chargesCents: number;
  /** Suma de los pagos registrados. */
  paidCents: number;
};

export type StatementStatus =
  | "open" // todavía acumula compras
  | "closed" // cerrado, sin pagar
  | "partial" // cerrado, con un pago que no lo cubre
  | "paid"
  | "empty"; // cerrado sin nada para pagar

export type StatementState = StatementInput & {
  /** Lo que quedó sin pagar del resumen anterior. */
  previousBalanceCents: number;
  totalCents: number;
  remainingCents: number;
  /** Parte de `remainingCents` que ya pasó al resumen siguiente como saldo anterior. */
  carriedCents: number;
  /** Lo que todavía hay que pagar por este resumen (0 si pasó al siguiente). */
  outstandingCents: number;
  status: StatementStatus;
};

/**
 * Calcula el estado de los resúmenes de una tarjeta.
 *
 * Lo que queda sin pagar de un resumen pasa al siguiente como "saldo anterior"
 * recién cuando pasó su fecha de pago; hasta entonces sigue siendo deuda del
 * resumen original. Así nunca aparece en los dos.
 */
export function computeStatements(
  inputs: readonly StatementInput[],
  today: ISODate,
): StatementState[] {
  const sorted = [...inputs].sort((a, b) => a.period.localeCompare(b.period));
  const states: StatementState[] = [];
  let carry = 0;

  sorted.forEach((input, index) => {
    const previousBalanceCents = carry;
    const totalCents = input.installmentsCents + input.chargesCents + previousBalanceCents;
    const remainingCents = Math.max(totalCents - input.paidCents, 0);

    let status: StatementStatus;
    if (today <= input.closingDate) status = "open";
    else if (totalCents <= 0) status = "empty";
    else if (remainingCents === 0) status = "paid";
    else if (input.paidCents > 0) status = "partial";
    else status = "closed";

    const hasNext = index < sorted.length - 1;
    const overdue = (status === "closed" || status === "partial") && today > input.payDate;
    const carriedCents = overdue && hasNext ? remainingCents : 0;
    carry = carriedCents;

    states.push({
      ...input,
      previousBalanceCents,
      totalCents,
      remainingCents,
      carriedCents,
      outstandingCents: remainingCents - carriedCents,
      status,
    });
  });

  return states;
}

export type CardDebtSummary = {
  /** Todo lo pendiente: resúmenes cerrados sin pagar + todas las cuotas futuras. */
  totalCents: number;
  /** Lo que toca pagar este mes (por fecha de pago). */
  thisMonthCents: number;
  /** Mes del último pago pendiente; null si no se debe nada. */
  endsMonth: ISOMonth | null;
};

/** Resumen de deuda de una tarjeta (pensado para la tarjeta de un tercero, ej. papá). */
export function cardDebtSummary(states: readonly StatementState[], today: ISODate): CardDebtSummary {
  const currentMonth = monthOf(today);
  let totalCents = 0;
  let thisMonthCents = 0;
  let endsMonth: ISOMonth | null = null;

  for (const state of states) {
    if (state.outstandingCents <= 0) continue;
    totalCents += state.outstandingCents;
    const payMonth = monthOf(state.payDate);
    // Lo vencido que no pudo pasar a otro resumen también toca ahora.
    if (payMonth <= currentMonth && state.status !== "open") thisMonthCents += state.outstandingCents;
    else if (payMonth === currentMonth) thisMonthCents += state.outstandingCents;
    if (endsMonth === null || payMonth > endsMonth) endsMonth = payMonth;
  }

  if (endsMonth !== null && endsMonth < currentMonth) endsMonth = currentMonth;
  return { totalCents, thisMonthCents, endsMonth };
}
