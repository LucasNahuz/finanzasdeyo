import { addMonthsISO, monthOf, type ISODate, type ISOMonth } from "./dates";

export type GoalMovement = {
  kind: "savings_deposit" | "savings_withdrawal";
  amountCents: number;
  date: ISODate;
};

export type GoalInput = {
  targetCents: number;
  targetDate: ISODate | null;
  /** Aporte mensual planificado (0 = sin plan). */
  monthlyCents: number;
  movements: readonly GoalMovement[];
};

export type GoalSummary = {
  savedCents: number;
  remainingCents: number;
  /** Entre 0 y 1. */
  progress: number;
  reached: boolean;
  /** Aportes de este mes. */
  depositedThisMonthCents: number;
  /** Lo que falta aportar este mes según el plan. */
  pendingThisMonthCents: number;
  /** Con fecha objetivo: cuánto hay que aportar por mes para llegar. */
  neededMonthlyCents: number | null;
  /** Con aporte mensual: en qué mes se llega. */
  etaMonth: ISOMonth | null;
};

function monthsBetween(from: ISOMonth, to: ISOMonth): number {
  const [fy = 0, fm = 1] = from.split("-").map(Number);
  const [ty = 0, tm = 1] = to.split("-").map(Number);
  return (ty - fy) * 12 + (tm - fm);
}

export function goalSummary(goal: GoalInput, today: ISODate): GoalSummary {
  const month = monthOf(today);
  let savedCents = 0;
  let depositedThisMonthCents = 0;
  for (const movement of goal.movements) {
    const sign = movement.kind === "savings_deposit" ? 1 : -1;
    savedCents += sign * movement.amountCents;
    if (sign === 1 && monthOf(movement.date) === month) depositedThisMonthCents += movement.amountCents;
  }
  savedCents = Math.max(savedCents, 0);
  const remainingCents = Math.max(goal.targetCents - savedCents, 0);
  const reached = remainingCents === 0;
  const pendingThisMonthCents = Math.min(
    Math.max(goal.monthlyCents - depositedThisMonthCents, 0),
    remainingCents,
  );

  let neededMonthlyCents: number | null = null;
  if (goal.targetDate && !reached) {
    // Cuenta este mes si todavía no aportaste, y el mes de la fecha objetivo.
    const monthsLeft = Math.max(monthsBetween(month, monthOf(goal.targetDate)) + 1, 1);
    neededMonthlyCents = Math.ceil(remainingCents / monthsLeft);
  }

  let etaMonth: ISOMonth | null = null;
  if (!reached && goal.monthlyCents > 0) {
    const afterThisMonth = remainingCents - pendingThisMonthCents;
    etaMonth = addMonthsISO(month, Math.ceil(afterThisMonth / goal.monthlyCents));
  }

  return {
    savedCents,
    remainingCents,
    progress: Math.min(savedCents / goal.targetCents, 1),
    reached,
    depositedThisMonthCents,
    pendingThisMonthCents,
    neededMonthlyCents,
    etaMonth,
  };
}

/**
 * Aporte planificado para un mes futuro, suponiendo que cumplís el plan en los
 * meses anteriores: el último aporte puede ser menor y después ya no hay más.
 */
export function plannedContribution(goal: GoalInput, today: ISODate, month: ISOMonth): number {
  const summary = goalSummary(goal, today);
  const ahead = monthsBetween(monthOf(today), month);
  if (ahead < 0 || goal.monthlyCents <= 0) return 0;
  if (ahead === 0) return summary.pendingThisMonthCents;
  const remaining =
    summary.remainingCents - summary.pendingThisMonthCents - goal.monthlyCents * (ahead - 1);
  return Math.max(Math.min(goal.monthlyCents, remaining), 0);
}
