import type { ISODate, ISOMonth } from "./dates";
import { dayInMonth } from "./statements";

export type IncomeSource = {
  id: string;
  kind: "salary" | "aguinaldo" | "extra";
  name: string;
  /** null en aguinaldo = 50% del sueldo. */
  amountCents: number | null;
  payDay: number | null;
  active: boolean;
};

export type ExpectedIncome = {
  sourceId: string;
  kind: IncomeSource["kind"];
  name: string;
  date: ISODate;
  amountCents: number;
};

/** Por ley, el aguinaldo se paga hasta el 30 de junio y hasta el 18 de diciembre. */
const AGUINALDO_DAY: Record<string, number> = { "06": 30, "12": 18 };

/** Ingresos que se esperan cobrar en un mes: sueldo, aguinaldo (junio y diciembre) y extras fijos. */
export function expectedIncome(sources: readonly IncomeSource[], month: ISOMonth): ExpectedIncome[] {
  const active = sources.filter((source) => source.active);
  const salaryCents = active
    .filter((source) => source.kind === "salary")
    .reduce((sum, source) => sum + (source.amountCents ?? 0), 0);
  const monthNumber = month.slice(5, 7);
  const result: ExpectedIncome[] = [];

  for (const source of active) {
    if (source.kind === "aguinaldo") {
      const day = AGUINALDO_DAY[monthNumber];
      if (!day) continue;
      const amountCents = source.amountCents ?? Math.round(salaryCents / 2);
      if (amountCents <= 0) continue;
      result.push({
        sourceId: source.id,
        kind: source.kind,
        name: source.name,
        date: dayInMonth(month, source.payDay ?? day),
        amountCents,
      });
    } else if (source.amountCents) {
      result.push({
        sourceId: source.id,
        kind: source.kind,
        name: source.name,
        date: dayInMonth(month, source.payDay ?? 1),
        amountCents: source.amountCents,
      });
    }
  }
  return result.sort((a, b) => a.date.localeCompare(b.date));
}
