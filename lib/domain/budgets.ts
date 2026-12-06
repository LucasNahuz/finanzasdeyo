export type BudgetLevel = "ok" | "warn" | "over";

/** Aviso al 80% y al 100% del presupuesto. */
export const WARN_RATIO = 0.8;

export type Budget = { categoryId: string; monthlyCents: number };

export type BudgetProgress = Budget & {
  spentCents: number;
  /** Puede ser negativo si te pasaste. */
  remainingCents: number;
  /** Gastado / presupuesto (puede superar 1). */
  ratio: number;
  level: BudgetLevel;
};

export function budgetLevel(spentCents: number, monthlyCents: number): BudgetLevel {
  if (spentCents >= monthlyCents) return "over";
  // En centavos enteros para no depender de decimales (80% exacto ya avisa).
  return spentCents * 10 >= monthlyCents * 8 ? "warn" : "ok";
}

/** Avance de cada presupuesto según el consumo del mes, del más cerca del límite al más lejos. */
export function budgetProgress(
  budgets: readonly Budget[],
  spentByCategory: ReadonlyMap<string, number>,
): BudgetProgress[] {
  return budgets
    .map((budget) => {
      const spentCents = spentByCategory.get(budget.categoryId) ?? 0;
      return {
        ...budget,
        spentCents,
        remainingCents: budget.monthlyCents - spentCents,
        ratio: spentCents / budget.monthlyCents,
        level: budgetLevel(spentCents, budget.monthlyCents),
      };
    })
    .sort((a, b) => b.ratio - a.ratio);
}

/**
 * ¿Este gasto hizo cruzar un umbral? Devuelve "warn" al pasar el 80%, "over" al
 * pasar el 100%, o null si no cambió de nivel (para no avisar en cada gasto).
 */
export function budgetAlert(
  beforeCents: number,
  afterCents: number,
  monthlyCents: number,
): Exclude<BudgetLevel, "ok"> | null {
  const before = budgetLevel(beforeCents, monthlyCents);
  const after = budgetLevel(afterCents, monthlyCents);
  if (after === "ok" || after === before) return null;
  if (before === "over") return null;
  return after;
}

/**
 * Lo que hay que reservar para gastos variables: la suma de los presupuestos de
 * categorías que no son ya un gasto fijo (esos ya están en los compromisos).
 */
export function variableBudgetsCents(
  budgets: readonly Budget[],
  fixedCategoryIds: ReadonlySet<string>,
): number {
  return budgets
    .filter((budget) => !fixedCategoryIds.has(budget.categoryId))
    .reduce((sum, budget) => sum + budget.monthlyCents, 0);
}
