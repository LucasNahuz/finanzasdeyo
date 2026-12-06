import { billOccursIn, type BillSchedule } from "./bills";
import { addMonthsISO, monthOf, parseISODate, type ISODate, type ISOMonth } from "./dates";
import { debtSummary, installmentDueDate, type DebtInput } from "./debts";
import { goalSummary, plannedContribution, type GoalInput } from "./goals";
import { expectedIncome, type IncomeSource } from "./income";
import type { StatementState } from "./statement-balance";
import {
  dayInMonth,
  findStatementForPurchase,
  statementPayDate,
  statementSequence,
  type CardConfig,
} from "./statements";

// ---------------------------------------------------------------------------
// Entrada: todo lo que hace falta saber para planificar (sin Supabase)
// ---------------------------------------------------------------------------

export type PlanCard = {
  id: string;
  name: string;
  holderType: "own" | "third_party";
  holderName: string | null;
  config: CardConfig;
  /** Resúmenes existentes con su estado ya calculado. */
  statements: readonly StatementState[];
};

export type PlanBill = BillSchedule & {
  id: string;
  name: string;
  estimatedCents: number;
  active: boolean;
  /** Si el medio habitual es una tarjeta (débito automático), su id. */
  cardId: string | null;
};

/** Obligación ya generada de un gasto fijo (las de meses lejanos todavía no existen). */
export type PlanOccurrence = {
  id: string;
  billId: string;
  period: ISOMonth;
  dueDate: ISODate;
  estimatedCents: number;
  skipped: boolean;
  payment: { amountCents: number; withCard: boolean } | null;
};

export type PlanDebt = {
  id: string;
  counterparty: string;
  closed: boolean;
  input: DebtInput;
  payments: ReadonlyArray<{ date: ISODate; amountCents: number }>;
};

export type PlanGoal = { id: string; name: string; input: GoalInput };

export type PlanInput = {
  today: ISODate;
  incomeSources: readonly IncomeSource[];
  /** Ingresos ya cobrados (movimientos). `sourceId` null = ingreso extra. */
  receivedIncome: ReadonlyArray<{ sourceId: string | null; date: ISODate; amountCents: number; label?: string }>;
  cards: readonly PlanCard[];
  bills: readonly PlanBill[];
  occurrences: readonly PlanOccurrence[];
  debts: readonly PlanDebt[];
  /** Metas de ahorro activas: su aporte mensual cuenta como compromiso. */
  goals?: readonly PlanGoal[];
};

// ---------------------------------------------------------------------------
// Salida
// ---------------------------------------------------------------------------

export type CommitmentGroup = "fixed" | "card" | "third_party" | "debt" | "goal";

export const GROUP_LABELS: Record<CommitmentGroup, string> = {
  fixed: "Gastos fijos",
  card: "Tarjetas",
  third_party: "Tarjetas de otra persona",
  debt: "Préstamos y deudas",
  goal: "Ahorro y metas",
};

export type Commitment = {
  key: string;
  group: CommitmentGroup;
  label: string;
  /** Cuándo sale la plata. */
  date: ISODate;
  /** Lo que se esperaba pagar. */
  plannedCents: number;
  /** Lo que ya se pagó. */
  paidCents: number;
  /** Lo que falta pagar. */
  pendingCents: number;
  /** Lo que cuenta para el plan: lo pagado más lo pendiente. */
  amountCents: number;
  detail: Array<{ label: string; amountCents: number }>;
  /** Para armar el botón "Pagar". */
  ref:
    | { type: "bill"; occurrenceId: string | null; billId: string }
    | { type: "statement"; cardId: string; statementId: string }
    | { type: "debt"; debtId: string }
    | { type: "goal"; goalId: string };
};

export type PlannedIncome = {
  key: string;
  label: string;
  date: ISODate;
  expectedCents: number;
  /** null = todavía no se cobró. */
  receivedCents: number | null;
  amountCents: number;
};

export type MonthPlan = {
  month: ISOMonth;
  incomes: PlannedIncome[];
  incomeCents: number;
  commitments: Commitment[];
  groups: Array<{ group: CommitmentGroup; label: string; totalCents: number; items: Commitment[] }>;
  /** Total de compromisos del mes (pagados + pendientes). */
  committedCents: number;
  plannedCents: number;
  paidCents: number;
  pendingCents: number;
  /** Libre = ingresos − compromisos. */
  freeCents: number;
};

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

function incomesFor(input: PlanInput, month: ISOMonth): PlannedIncome[] {
  const received = input.receivedIncome.filter((income) => monthOf(income.date) === month);
  const expected: PlannedIncome[] = expectedIncome(input.incomeSources, month).map((income) => {
    const own = received.filter((r) => r.sourceId === income.sourceId);
    const receivedCents = own.length > 0 ? sum(own.map((r) => r.amountCents)) : null;
    return {
      key: income.sourceId,
      label: income.name,
      date: income.date,
      expectedCents: income.amountCents,
      receivedCents,
      amountCents: receivedCents ?? income.amountCents,
    };
  });
  const known = new Set(expected.map((income) => income.key));
  // Ingresos extra (o de una fuente que este mes no se esperaba): cuentan lo cobrado.
  const extras = received
    .filter((r) => r.sourceId === null || !known.has(r.sourceId))
    .map((r, index) => ({
      key: `extra-${index}`,
      label: r.label ?? "Ingreso extra",
      date: r.date,
      expectedCents: 0,
      receivedCents: r.amountCents,
      amountCents: r.amountCents,
    }));
  return [...expected, ...extras].sort((a, b) => a.date.localeCompare(b.date));
}

type BillDue = {
  bill: PlanBill;
  occurrence: PlanOccurrence | null;
  period: ISOMonth;
  dueDate: ISODate;
  estimatedCents: number;
};

/** Vencimientos de gastos fijos de un mes, sin los que marcaste "no se paga". */
function billsDueIn(input: PlanInput, period: ISOMonth): BillDue[] {
  const result: BillDue[] = [];
  for (const bill of input.bills) {
    const occurrence =
      input.occurrences.find((o) => o.billId === bill.id && o.period === period) ?? null;
    if (occurrence?.skipped) continue;
    if (!occurrence && !(bill.active && billOccursIn(bill, period))) continue;
    result.push({
      bill,
      occurrence,
      period,
      dueDate: occurrence?.dueDate ?? dayInMonth(period, bill.dueDay),
      estimatedCents: occurrence?.estimatedCents ?? bill.estimatedCents,
    });
  }
  return result;
}

function fixedCommitments(input: PlanInput, month: ISOMonth): Commitment[] {
  const currentMonth = monthOf(input.today);
  const cardIds = new Set(input.cards.map((card) => card.id));
  const dues = billsDueIn(input, month);
  // En el mes actual también cuenta lo que quedó vencido de meses anteriores.
  if (month === currentMonth) {
    for (const occurrence of input.occurrences) {
      if (occurrence.period >= month || occurrence.skipped || occurrence.payment) continue;
      const bill = input.bills.find((b) => b.id === occurrence.billId);
      if (bill) {
        dues.push({
          bill,
          occurrence,
          period: occurrence.period,
          dueDate: occurrence.dueDate,
          estimatedCents: occurrence.estimatedCents,
        });
      }
    }
  }

  const result: Commitment[] = [];
  for (const due of dues) {
    const payment = due.occurrence?.payment ?? null;
    // Pagado con tarjeta: ya está dentro de un resumen, no se cuenta dos veces.
    if (payment?.withCard) continue;
    // Débito automático en tarjeta sin confirmar: se proyecta dentro del resumen.
    if (!payment && due.bill.cardId && cardIds.has(due.bill.cardId)) continue;
    const paidCents = payment?.amountCents ?? 0;
    const pendingCents = payment ? 0 : due.estimatedCents;
    result.push({
      key: `bill-${due.bill.id}-${due.period}`,
      group: "fixed",
      label: due.bill.name,
      date: due.dueDate,
      plannedCents: due.estimatedCents,
      paidCents,
      pendingCents,
      amountCents: paidCents + pendingCents,
      detail: [],
      ref: { type: "bill", occurrenceId: due.occurrence?.id ?? null, billId: due.bill.id },
    });
  }
  return result;
}

/** Fijos con débito automático en tarjeta que todavía no confirmaste, por resumen. */
function projectedCardBills(
  input: PlanInput,
  card: PlanCard,
  month: ISOMonth,
): Map<ISOMonth, Array<{ label: string; amountCents: number }>> {
  const byPeriod = new Map<ISOMonth, Array<{ label: string; amountCents: number }>>();
  // Un gasto puede pagarse hasta dos o tres meses después de su fecha.
  for (let delta = -3; delta <= 0; delta++) {
    for (const due of billsDueIn(input, addMonthsISO(month, delta))) {
      if (due.bill.cardId !== card.id || due.occurrence?.payment) continue;
      const statement = findStatementForPurchase(card.config, card.statements, due.dueDate);
      if (monthOf(statementPayDate(card.config, statement)) !== month) continue;
      const list = byPeriod.get(statement.period) ?? [];
      list.push({ label: `${due.bill.name} (estimado)`, amountCents: due.estimatedCents });
      byPeriod.set(statement.period, list);
    }
  }
  return byPeriod;
}

function cardCommitments(input: PlanInput, month: ISOMonth): Commitment[] {
  const result: Commitment[] = [];
  for (const card of input.cards) {
    const projected = projectedCardBills(input, card, month);
    const periods = new Set<ISOMonth>(projected.keys());
    for (const statement of card.statements) {
      if (monthOf(statement.payDate) === month) periods.add(statement.period);
    }

    for (const period of [...periods].sort()) {
      const state = card.statements.find((s) => s.period === period);
      const extra = projected.get(period) ?? [];
      const extraCents = sum(extra.map((item) => item.amountCents));
      // Lo que ya pasó al resumen siguiente como saldo anterior se cuenta allá.
      const ownCents = state ? state.totalCents - state.carriedCents : 0;
      const plannedCents = ownCents + extraCents;
      if (plannedCents <= 0) continue;
      const paidCents = state ? Math.min(state.paidCents, ownCents) : 0;
      const pendingCents = (state?.outstandingCents ?? 0) + extraCents;
      const dates =
        state ?? statementSequence(card.config, card.statements, period, 1)[0];
      const detail: Commitment["detail"] = [];
      if (state && state.installmentsCents > 0) {
        detail.push({ label: "Compras y cuotas", amountCents: state.installmentsCents });
      }
      if (state && state.chargesCents > 0) {
        detail.push({ label: "Otros cargos", amountCents: state.chargesCents });
      }
      if (state && state.previousBalanceCents > 0) {
        detail.push({ label: "Saldo anterior", amountCents: state.previousBalanceCents });
      }
      detail.push(...extra);

      result.push({
        key: `card-${card.id}-${period}`,
        group: card.holderType === "third_party" ? "third_party" : "card",
        label:
          card.holderType === "third_party"
            ? `${card.holderName ?? "Titular"} · ${card.name}`
            : card.name,
        date: state?.payDate ?? (dates ? statementPayDate(card.config, dates) : `${month}-01`),
        plannedCents,
        paidCents,
        pendingCents,
        amountCents: paidCents + pendingCents,
        detail,
        ref: { type: "statement", cardId: card.id, statementId: state?.id ?? "" },
      });
    }
  }
  return result;
}

function debtCommitments(input: PlanInput, month: ISOMonth): Commitment[] {
  const currentMonth = monthOf(input.today);
  const result: Commitment[] = [];
  for (const debt of input.debts) {
    const paid = debt.payments.filter((payment) => monthOf(payment.date) === month);
    const paidCents = sum(paid.map((payment) => payment.amountCents));
    const pending: Array<{ number: number; dueDate: ISODate; amountCents: number }> = [];
    const plan = debt.input.plan;
    if (plan && !debt.closed) {
      const summary = debtSummary(debt.input);
      for (let n = (summary.installmentsPaid ?? 0) + 1; n <= plan.installmentsCount; n++) {
        const dueDate = installmentDueDate(plan, n);
        const dueMonth = monthOf(dueDate);
        if (dueMonth > month) break;
        // Las cuotas atrasadas se suman al mes actual.
        if (dueMonth === month || month === currentMonth) {
          pending.push({ number: n, dueDate, amountCents: plan.installmentCents });
        }
      }
    }
    const pendingCents = sum(pending.map((p) => p.amountCents));
    if (paidCents === 0 && pendingCents === 0) continue;
    result.push({
      key: `debt-${debt.id}-${month}`,
      group: "debt",
      label: debt.counterparty,
      date: pending[0]?.dueDate ?? paid[0]?.date ?? `${month}-01`,
      plannedCents: paidCents + pendingCents,
      paidCents,
      pendingCents,
      amountCents: paidCents + pendingCents,
      detail: pending.map((p) => ({
        label: `Cuota ${p.number} de ${plan?.installmentsCount ?? p.number}`,
        amountCents: p.amountCents,
      })),
      ref: { type: "debt", debtId: debt.id },
    });
  }
  return result;
}

function goalCommitments(input: PlanInput, month: ISOMonth): Commitment[] {
  const currentMonth = monthOf(input.today);
  const result: Commitment[] = [];
  for (const goal of input.goals ?? []) {
    const pendingCents = plannedContribution(goal.input, input.today, month);
    const paidCents =
      month === currentMonth ? goalSummary(goal.input, input.today).depositedThisMonthCents : 0;
    if (pendingCents === 0 && paidCents === 0) continue;
    result.push({
      key: `goal-${goal.id}-${month}`,
      group: "goal",
      label: goal.name,
      // No tiene vencimiento: se muestra al final del mes.
      date: dayInMonth(month, 31),
      plannedCents: Math.max(goal.input.monthlyCents, paidCents),
      paidCents,
      pendingCents,
      amountCents: paidCents + pendingCents,
      detail: [],
      ref: { type: "goal", goalId: goal.id },
    });
  }
  return result;
}

/** Plan de un mes: ingresos esperados, compromisos y cuánto queda libre. */
export function buildMonthPlan(input: PlanInput, month: ISOMonth): MonthPlan {
  const incomes = incomesFor(input, month);
  const commitments = [
    ...fixedCommitments(input, month),
    ...cardCommitments(input, month),
    ...debtCommitments(input, month),
    ...goalCommitments(input, month),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.label.localeCompare(b.label));

  const groups = (Object.keys(GROUP_LABELS) as CommitmentGroup[])
    .map((group) => {
      const items = commitments.filter((c) => c.group === group);
      return {
        group,
        label: GROUP_LABELS[group],
        totalCents: sum(items.map((c) => c.amountCents)),
        items,
      };
    })
    .filter((group) => group.items.length > 0);

  const incomeCents = sum(incomes.map((income) => income.amountCents));
  const committedCents = sum(commitments.map((c) => c.amountCents));
  return {
    month,
    incomes,
    incomeCents,
    commitments,
    groups,
    committedCents,
    plannedCents: sum(commitments.map((c) => c.plannedCents)),
    paidCents: sum(commitments.map((c) => c.paidCents)),
    pendingCents: sum(commitments.map((c) => c.pendingCents)),
    freeCents: incomeCents - committedCents,
  };
}

/** Planes de `count` meses seguidos (para el gráfico). */
export function buildHorizon(input: PlanInput, fromMonth: ISOMonth, count: number): MonthPlan[] {
  return Array.from({ length: count }, (_, i) => buildMonthPlan(input, addMonthsISO(fromMonth, i)));
}

export type PlanEnding = { label: string; lastMonth: ISOMonth; amountCents: number };

/**
 * Avisos de cuotas que terminan: si la última cuota se paga en marzo,
 * en abril se libera ese monto.
 */
export function releases(
  endings: readonly PlanEnding[],
  months: readonly ISOMonth[],
): Array<{ month: ISOMonth; amountCents: number; labels: string[] }> {
  return months
    .map((month) => {
      const ended = endings.filter((ending) => addMonthsISO(ending.lastMonth, 1) === month);
      return {
        month,
        amountCents: sum(ended.map((ending) => ending.amountCents)),
        labels: ended.map((ending) => ending.label),
      };
    })
    .filter((release) => release.amountCents > 0);
}

/** Días que faltan del mes, contando hoy. */
export function daysLeftInMonth(today: ISODate): number {
  const last = dayInMonth(monthOf(today), 31);
  return parseISODate(last).getDate() - parseISODate(today).getDate() + 1;
}

export type Available = {
  availableCents: number;
  daysLeft: number;
  /** 0 si no queda disponible. */
  perDayCents: number;
};

/**
 * "Disponible este mes" = ingresos del mes − plata que ya salió − compromisos
 * que todavía falta pagar este mes. Cada mes arranca de cero.
 */
export function availableThisMonth(args: {
  today: ISODate;
  incomeCents: number;
  cashOutCents: number;
  pendingCents: number;
}): Available {
  const availableCents = args.incomeCents - args.cashOutCents - args.pendingCents;
  const daysLeft = daysLeftInMonth(args.today);
  return {
    availableCents,
    daysLeft,
    perDayCents: availableCents > 0 ? Math.floor(availableCents / daysLeft) : 0,
  };
}

// ---------------------------------------------------------------------------
// Calendario
// ---------------------------------------------------------------------------

export type CalendarEventKind = "income" | "fixed" | "card" | "closing" | "debt" | "rent";

export type CalendarEvent = {
  date: ISODate;
  kind: CalendarEventKind;
  label: string;
  amountCents: number | null;
  done: boolean;
};

export type RentDates = { name: string; nextAdjustmentDate: ISODate | null; endDate: ISODate };

/** Todo lo que pasa en un mes: cobros, vencimientos, cierres de tarjeta y fechas del alquiler. */
export function calendarEvents(
  input: PlanInput,
  month: ISOMonth,
  rents: readonly RentDates[] = [],
): CalendarEvent[] {
  const plan = buildMonthPlan(input, month);
  const events: CalendarEvent[] = [];

  for (const income of plan.incomes) {
    events.push({
      date: income.date,
      kind: "income",
      label: `Cobrás ${income.label.toLowerCase()}`,
      amountCents: income.amountCents,
      done: income.receivedCents !== null,
    });
  }
  for (const commitment of plan.commitments) {
    if (monthOf(commitment.date) !== month) continue; // atrasados de otros meses
    if (commitment.group === "goal") continue; // los aportes no tienen fecha
    events.push({
      date: commitment.date,
      kind: commitment.group === "fixed" ? "fixed" : commitment.group === "debt" ? "debt" : "card",
      label:
        commitment.group === "third_party"
          ? `Pagarle a ${commitment.label}`
          : commitment.group === "card"
            ? `Vence ${commitment.label}`
            : commitment.label,
      amountCents: commitment.amountCents,
      done: commitment.pendingCents === 0,
    });
  }
  for (const card of input.cards) {
    const candidates = statementSequence(card.config, card.statements, addMonthsISO(month, -1), 3);
    for (const statement of candidates) {
      if (monthOf(statement.closingDate) === month) {
        events.push({
          date: statement.closingDate,
          kind: "closing",
          label: `Cierra ${card.name}`,
          amountCents: null,
          done: statement.closingDate < input.today,
        });
      }
    }
  }
  // Fijos con débito automático en tarjeta: se avisan en su fecha aunque se paguen con el resumen.
  const cardIds = new Set(input.cards.map((card) => card.id));
  for (const due of billsDueIn(input, month)) {
    if (!due.bill.cardId || !cardIds.has(due.bill.cardId)) continue;
    const payment = due.occurrence?.payment ?? null;
    if (payment && !payment.withCard) continue; // ya salió como compromiso común
    events.push({
      date: due.dueDate,
      kind: "fixed",
      label: `${due.bill.name} (a la tarjeta)`,
      amountCents: payment?.amountCents ?? due.estimatedCents,
      done: payment !== null,
    });
  }
  for (const rent of rents) {
    if (rent.nextAdjustmentDate && monthOf(rent.nextAdjustmentDate) === month) {
      events.push({
        date: rent.nextAdjustmentDate,
        kind: "rent",
        label: `Ajuste de ${rent.name.toLowerCase()}`,
        amountCents: null,
        done: false,
      });
    }
    if (monthOf(rent.endDate) === month) {
      events.push({
        date: rent.endDate,
        kind: "rent",
        label: `Termina el contrato de ${rent.name.toLowerCase()}`,
        amountCents: null,
        done: false,
      });
    }
  }
  return events.sort((a, b) => a.date.localeCompare(b.date) || a.label.localeCompare(b.label));
}
