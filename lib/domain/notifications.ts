import type { BudgetProgress } from "./budgets";
import { addDaysISO, addMonthsISO, formatShortDate, monthOf } from "./dates";
import { expectedIncome } from "./income";
import { formatMoneyCompact } from "./money";
import { buildMonthPlan, type PlanInput, type RentDates } from "./planning";
import { statementSequence } from "./statements";

export type AppNotification = {
  /** Identifica el aviso para no mandarlo dos veces. */
  key: string;
  title: string;
  body: string;
  /** A dónde lleva al tocarlo. */
  url: string;
};

export type NotificationInput = {
  plan: PlanInput;
  rents: readonly RentDates[];
  /** Presupuestos del mes actual con su nombre de categoría. */
  budgets: ReadonlyArray<BudgetProgress & { name: string }>;
};

/** Días de anticipación de cada aviso. */
export const DUE_SOON_DAYS = 3;
export const RENT_ADJUSTMENT_DAYS = 15;
export const CONTRACT_END_DAYS = 60;

/** Avisos que corresponde mandar hoy (el cron corre una vez por día, a las 9 de Argentina). */
export function dailyNotifications(input: NotificationInput): AppNotification[] {
  const { plan, rents, budgets } = input;
  const today = plan.today;
  const result: AppNotification[] = [];

  // Vencimientos de hoy y de acá a 3 días.
  for (const [offset, when] of [
    [0, "Hoy vence"],
    [DUE_SOON_DAYS, `En ${DUE_SOON_DAYS} días vence`],
  ] as const) {
    const date = addDaysISO(today, offset);
    const due = buildMonthPlan(plan, monthOf(date)).commitments.filter(
      (c) => c.date === date && c.pendingCents > 0 && c.group !== "goal",
    );
    for (const commitment of due) {
      const isThirdParty = commitment.group === "third_party";
      result.push({
        key: `due-${commitment.key}-d${offset}`,
        title: isThirdParty
          ? `${offset === 0 ? "Hoy" : `En ${DUE_SOON_DAYS} días`} le pagás a ${commitment.label}`
          : `${when} ${commitment.label}`,
        body: `Tenés que pagar ${formatMoneyCompact(commitment.pendingCents)}.`,
        url:
          commitment.ref.type === "statement"
            ? `/tarjetas/${commitment.ref.cardId}`
            : commitment.ref.type === "debt"
              ? "/deudas"
              : "/fijos",
      });
    }
  }

  // Mañana cierra la tarjeta.
  const tomorrow = addDaysISO(today, 1);
  for (const card of plan.cards) {
    const closing = statementSequence(card.config, card.statements, addMonthsISO(monthOf(tomorrow), -1), 3)
      .find((statement) => statement.closingDate === tomorrow);
    if (closing) {
      result.push({
        key: `closing-${card.id}-${closing.closingDate}`,
        title: `Mañana cierra tu ${card.name}`,
        body: "Lo que compres desde pasado mañana entra en el resumen siguiente.",
        url: `/tarjetas/${card.id}`,
      });
    }
  }

  // Alquiler: ajuste y fin de contrato.
  for (const rent of rents) {
    if (rent.nextAdjustmentDate === addDaysISO(today, RENT_ADJUSTMENT_DAYS)) {
      result.push({
        key: `rent-adjust-${rent.name}-${rent.nextAdjustmentDate}`,
        title: `En ${RENT_ADJUSTMENT_DAYS} días ajusta el ${rent.name.toLowerCase()}`,
        body: `El ${formatShortDate(rent.nextAdjustmentDate)} cambia el monto. Cuando lo sepas, cargalo en Gastos fijos.`,
        url: "/fijos",
      });
    }
    if (rent.endDate === addDaysISO(today, CONTRACT_END_DAYS)) {
      result.push({
        key: `rent-end-${rent.name}-${rent.endDate}`,
        title: `En ${CONTRACT_END_DAYS} días termina tu contrato de ${rent.name.toLowerCase()}`,
        body: `Vence el ${formatShortDate(rent.endDate)}. Es buen momento para hablar la renovación.`,
        url: "/fijos",
      });
    }
  }

  // Día de cobro.
  const salaryToday = expectedIncome(plan.incomeSources, monthOf(today)).some(
    (income) => income.kind === "salary" && income.date === today,
  );
  if (salaryToday) {
    result.push({
      key: `payday-${today}`,
      title: "¿Cobraste?",
      body: "Confirmá el sueldo y mirá tu plan del mes.",
      url: "/planificar",
    });
  }

  // Presupuestos que pasaron el 80% (un aviso por nivel y por mes).
  const month = monthOf(today);
  for (const budget of budgets) {
    if (budget.level === "ok") continue;
    const percent = Math.round(budget.ratio * 100);
    result.push({
      key: `budget-${budget.categoryId}-${month}-${budget.level}`,
      title:
        budget.level === "over"
          ? `Te pasaste del presupuesto de ${budget.name}`
          : `Ya usaste el ${percent}% del presupuesto de ${budget.name}`,
      body:
        budget.level === "over"
          ? `Vas ${formatMoneyCompact(-budget.remainingCents)} arriba este mes.`
          : `Te quedan ${formatMoneyCompact(budget.remainingCents)} para lo que resta del mes.`,
      url: "/presupuestos",
    });
  }

  return result;
}
