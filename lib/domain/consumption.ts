import { monthOf, type ISODate, type ISOMonth } from "./dates";

export type ConsumptionEntry = {
  kind: string;
  amountCents: number;
  date: ISODate;
  categoryId: string | null;
  /** Solo compras con tarjeta: sus cuotas (aunque sea una sola). */
  installments?: ReadonlyArray<{ amountCents: number; consumptionMonth: ISOMonth }>;
};

export type MonthConsumption = { totalCents: number; byCategory: Map<string, number> };

/**
 * Consumo de un mes (para presupuestos y reportes por categoría).
 *
 * - Gasto en un pago: cuenta completo en el mes de la compra.
 * - Compra en cuotas: cuenta una cuota por mes, empezando por el mes de la compra.
 * - Pagos de resúmenes, de deudas y movimientos de ahorro: no son consumo
 *   (lo que se pagó ya se contó cuando se hizo la compra).
 */
export function consumptionForMonth(
  entries: readonly ConsumptionEntry[],
  month: ISOMonth,
): MonthConsumption {
  const byCategory = new Map<string, number>();
  let totalCents = 0;

  for (const entry of entries) {
    if (entry.kind !== "expense") continue;
    const cents = entry.installments
      ? entry.installments
          .filter((installment) => installment.consumptionMonth === month)
          .reduce((sum, installment) => sum + installment.amountCents, 0)
      : monthOf(entry.date) === month
        ? entry.amountCents
        : 0;
    if (cents === 0) continue;
    totalCents += cents;
    const key = entry.categoryId ?? "";
    byCategory.set(key, (byCategory.get(key) ?? 0) + cents);
  }

  return { totalCents, byCategory };
}
