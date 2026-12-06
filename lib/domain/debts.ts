import { addMonthsISO, monthOf, type ISODate, type ISOMonth } from "./dates";
import { dayInMonth } from "./statements";

export type DebtPlan = {
  installmentCents: number;
  installmentsCount: number;
  /** Cuotas que ya estaban pagas cuando se cargó la deuda. */
  installmentsPaidBefore: number;
  dueDay: number;
  /** Mes en que vence la cuota 1. */
  firstMonth: ISOMonth;
};

export type DebtInput = {
  /** Monto total (deudas con una persona). En préstamos sale de las cuotas. */
  totalCents: number | null;
  plan: DebtPlan | null;
  /** Pagos registrados en la app. */
  payments: ReadonlyArray<{ amountCents: number }>;
};

export type DebtSummary = {
  totalCents: number;
  paidCents: number;
  remainingCents: number;
  /** Entre 0 y 1. */
  progress: number;
  installmentsPaid: number | null;
  installmentsCount: number | null;
  /** Próxima cuota a pagar (solo con plan y si falta alguna). */
  next: { number: number; dueDate: ISODate; amountCents: number } | null;
  /** Mes de la última cuota pendiente. */
  endsMonth: ISOMonth | null;
};

/**
 * Mes de la cuota 1, sabiendo que la próxima a pagar es la número `nextNumber`:
 * esa cuota vence en el próximo `dueDay` (hoy inclusive).
 */
export function firstMonthFor(today: ISODate, dueDay: number, nextNumber: number): ISOMonth {
  const thisMonth = monthOf(today);
  const nextDueMonth = dayInMonth(thisMonth, dueDay) >= today ? thisMonth : addMonthsISO(thisMonth, 1);
  return addMonthsISO(nextDueMonth, -(nextNumber - 1));
}

export function installmentDueDate(plan: DebtPlan, number: number): ISODate {
  return dayInMonth(addMonthsISO(plan.firstMonth, number - 1), plan.dueDay);
}

export function debtSummary(debt: DebtInput): DebtSummary {
  const paidInApp = debt.payments.reduce((sum, payment) => sum + payment.amountCents, 0);

  if (debt.plan) {
    const { installmentCents, installmentsCount, installmentsPaidBefore } = debt.plan;
    // Cada pago registrado cancela una cuota (el monto real puede diferir del estimado).
    const installmentsPaid = Math.min(
      installmentsCount,
      installmentsPaidBefore + debt.payments.length,
    );
    const remaining = installmentsCount - installmentsPaid;
    const totalCents = debt.totalCents ?? installmentCents * installmentsCount;
    const remainingCents = remaining * installmentCents;
    return {
      totalCents,
      paidCents: Math.max(totalCents - remainingCents, 0),
      remainingCents,
      progress: installmentsCount === 0 ? 1 : installmentsPaid / installmentsCount,
      installmentsPaid,
      installmentsCount,
      next:
        remaining > 0
          ? {
              number: installmentsPaid + 1,
              dueDate: installmentDueDate(debt.plan, installmentsPaid + 1),
              amountCents: installmentCents,
            }
          : null,
      endsMonth: remaining > 0 ? monthOf(installmentDueDate(debt.plan, installmentsCount)) : null,
    };
  }

  const totalCents = debt.totalCents ?? 0;
  const paidCents = Math.min(paidInApp, totalCents);
  return {
    totalCents,
    paidCents,
    remainingCents: totalCents - paidCents,
    progress: totalCents === 0 ? 1 : paidCents / totalCents,
    installmentsPaid: null,
    installmentsCount: null,
    next: null,
    endsMonth: null,
  };
}

/** Cuotas pendientes que vencen en un mes dado (para planificar). */
export function debtInstallmentsDueIn(
  debt: DebtInput,
  month: ISOMonth,
): Array<{ number: number; dueDate: ISODate; amountCents: number }> {
  if (!debt.plan) return [];
  const summary = debtSummary(debt);
  const result = [];
  for (let n = (summary.installmentsPaid ?? 0) + 1; n <= debt.plan.installmentsCount; n++) {
    const dueDate = installmentDueDate(debt.plan, n);
    if (monthOf(dueDate) === month) {
      result.push({ number: n, dueDate, amountCents: debt.plan.installmentCents });
    }
    if (monthOf(dueDate) > month) break;
  }
  return result;
}
