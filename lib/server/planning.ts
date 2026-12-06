import "server-only";
import { addDaysISO, addMonthsISO, monthOf, monthRange, type ISODate } from "@/lib/domain/dates";
import type { PlanEnding, PlanInput, RentDates } from "@/lib/domain/planning";
import { loadLedgers, type CardLedger } from "@/lib/queries/cards";
import { variableBudgetsCents } from "@/lib/domain/budgets";
import { loadBills, type BillsData } from "@/lib/server/bills";
import { loadBudgets, loadGoals, type BudgetsData, type GoalView } from "@/lib/server/budgets";
import type { Supabase } from "@/lib/server/cards";
import { loadDebts, loadIncomeSources, type DebtView } from "@/lib/server/debts";

export type PlanningData = {
  today: ISODate;
  input: PlanInput;
  rents: RentDates[];
  /** Planes de cuotas (tarjetas y préstamos) con el mes de su último pago. */
  endings: PlanEnding[];
  /** Plata que ya salió este mes: gastos sin tarjeta y pagos de resúmenes, deudas y ahorro. */
  cashOutCents: number;
  ledgers: CardLedger[];
  bills: BillsData;
  debts: DebtView[];
  /** Presupuestos con el consumo del mes actual. */
  budgets: BudgetsData;
  /** Suma de presupuestos de gastos variables (los que no son ya un gasto fijo). */
  variableBudgetsCents: number;
  goals: GoalView[];
};

/** Junta todo lo que necesitan Inicio, Planificar y Calendario. */
export async function loadPlanning(supabase: Supabase, today: ISODate): Promise<PlanningData> {
  const currentMonth = monthOf(today);
  const { start, endExclusive } = monthRange(currentMonth);

  const [ledgers, bills, debts, incomeSources, budgets, goals, monthRows, lastInstallments] = await Promise.all([
    loadLedgers(supabase, today),
    loadBills(supabase, today),
    loadDebts(supabase),
    loadIncomeSources(supabase),
    loadBudgets(supabase, currentMonth),
    loadGoals(supabase, today),
    supabase
      .from("transactions")
      .select("kind, amount_cents, date, payment_method_id, income_source_id, description")
      .gte("date", start)
      .lt("date", endExclusive)
      .limit(1000),
    supabase
      .from("installments")
      .select("number, amount_cents, statement_id, transactions!inner(description, installments_count)")
      .gt("transactions.installments_count", 1)
      .limit(1000),
  ]);
  const failed = monthRows.error ?? lastInstallments.error;
  if (failed) throw new Error(`No se pudo cargar la planificación: ${failed.message}`);

  const active = ledgers.filter((ledger) => !ledger.card.archived);
  const cardByMethod = new Map(ledgers.map((ledger) => [ledger.card.paymentMethodId, ledger.card.id]));

  let cashOutCents = 0;
  const receivedIncome: PlanInput["receivedIncome"][number][] = [];
  for (const row of monthRows.data ?? []) {
    if (row.kind === "income") {
      receivedIncome.push({
        sourceId: row.income_source_id,
        date: row.date,
        amountCents: row.amount_cents,
        label: row.description ?? undefined,
      });
    } else if (row.kind === "expense") {
      const withCard = row.payment_method_id !== null && cardByMethod.has(row.payment_method_id);
      if (!withCard) cashOutCents += row.amount_cents;
    } else if (row.kind !== "savings_withdrawal") {
      cashOutCents += row.amount_cents;
    } else {
      cashOutCents -= row.amount_cents;
    }
  }

  // Última cuota de cada compra: cuándo se termina de pagar.
  const payDateByStatement = new Map<string, { payDate: ISODate; cardName: string }>();
  for (const ledger of active) {
    for (const statement of ledger.statements) {
      payDateByStatement.set(statement.id, { payDate: statement.payDate, cardName: ledger.card.name });
    }
  }
  const endings: PlanEnding[] = [];
  for (const row of lastInstallments.data ?? []) {
    const statement = payDateByStatement.get(row.statement_id);
    if (!statement || row.number !== row.transactions.installments_count) continue;
    if (monthOf(statement.payDate) < currentMonth) continue;
    endings.push({
      label: row.transactions.description ?? `Cuotas de ${statement.cardName}`,
      lastMonth: monthOf(statement.payDate),
      amountCents: row.amount_cents,
    });
  }
  for (const debt of debts) {
    if (debt.closed || !debt.input.plan || !debt.summary.endsMonth) continue;
    endings.push({
      label: debt.counterparty,
      lastMonth: debt.summary.endsMonth,
      amountCents: debt.input.plan.installmentCents,
    });
  }

  const input: PlanInput = {
    today,
    incomeSources,
    receivedIncome,
    cards: active.map((ledger) => ({
      id: ledger.card.id,
      name: ledger.card.name,
      holderType: ledger.card.holderType,
      holderName: ledger.card.holderName,
      config: ledger.card,
      statements: ledger.statements,
    })),
    bills: bills.bills.map((bill) => ({
      id: bill.id,
      name: bill.name,
      estimatedCents: bill.estimatedCents,
      frequency: bill.frequency,
      anchorMonth: bill.anchorMonth,
      dueDay: bill.dueDay,
      active: bill.active,
      cardId: bill.paymentMethodId ? (cardByMethod.get(bill.paymentMethodId) ?? null) : null,
    })),
    occurrences: bills.occurrences.map((occurrence) => ({
      id: occurrence.id,
      billId: occurrence.billId,
      period: occurrence.period,
      dueDate: occurrence.dueDate,
      estimatedCents: occurrence.estimatedCents,
      skipped: occurrence.status === "skipped",
      payment: occurrence.payment
        ? {
            amountCents: occurrence.payment.amountCents,
            withCard:
              occurrence.payment.paymentMethodId !== null &&
              cardByMethod.has(occurrence.payment.paymentMethodId),
          }
        : null,
    })),
    debts: debts.map((debt) => ({
      id: debt.id,
      counterparty: debt.counterparty,
      closed: debt.closed,
      input: debt.input,
      payments: debt.payments,
    })),
    goals: goals
      .filter((goal) => !goal.archived)
      .map((goal) => ({ id: goal.id, name: goal.name, input: goal.input })),
  };

  return {
    today,
    input,
    rents: bills.bills
      .filter((bill) => bill.active && bill.rent)
      .map((bill) => ({
        name: bill.name,
        nextAdjustmentDate: bill.rent?.nextAdjustmentDate ?? null,
        endDate: bill.rent?.endDate ?? addDaysISO(today, -1),
      })),
    endings,
    cashOutCents,
    ledgers,
    bills,
    debts,
    budgets,
    variableBudgetsCents: variableBudgetsCents(
      budgets.budgets,
      new Set(bills.bills.filter((bill) => bill.active).map((bill) => bill.categoryId)),
    ),
    goals,
  };
}

export const PLAN_MONTHS_AHEAD = 6;

/** Meses que se pueden planificar: el actual y los 6 siguientes. */
export function planMonths(today: ISODate): string[] {
  const current = monthOf(today);
  return Array.from({ length: PLAN_MONTHS_AHEAD + 1 }, (_, i) => addMonthsISO(current, i));
}
