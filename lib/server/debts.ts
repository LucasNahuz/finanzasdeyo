import "server-only";
import { monthOf, type ISODate } from "@/lib/domain/dates";
import { debtSummary, type DebtInput, type DebtSummary } from "@/lib/domain/debts";
import type { IncomeSource } from "@/lib/domain/income";
import type { Supabase } from "@/lib/server/cards";

export type DebtView = {
  id: string;
  kind: "loan" | "personal";
  counterparty: string;
  notes: string | null;
  closed: boolean;
  input: DebtInput;
  summary: DebtSummary;
  payments: Array<{ id: string; date: ISODate; amountCents: number }>;
};

export async function loadDebts(supabase: Supabase): Promise<DebtView[]> {
  const [debts, payments] = await Promise.all([
    supabase.from("debts").select("*").order("created_at"),
    supabase
      .from("transactions")
      .select("id, debt_id, amount_cents, date")
      .eq("kind", "debt_payment")
      .order("date", { ascending: false })
      .limit(1000),
  ]);
  const failed = debts.error ?? payments.error;
  if (failed) throw new Error(`No se pudieron cargar las deudas: ${failed.message}`);

  return (debts.data ?? []).map((debt) => {
    const own = (payments.data ?? []).filter((p) => p.debt_id === debt.id);
    const hasPlan =
      debt.installment_cents !== null &&
      debt.installments_count !== null &&
      debt.due_day !== null &&
      debt.start_date !== null;
    const input: DebtInput = {
      totalCents: debt.total_cents,
      plan: hasPlan
        ? {
            installmentCents: debt.installment_cents as number,
            installmentsCount: debt.installments_count as number,
            installmentsPaidBefore: debt.installments_paid,
            dueDay: debt.due_day as number,
            firstMonth: monthOf(debt.start_date as string),
          }
        : null,
      payments: own.map((p) => ({ amountCents: p.amount_cents })),
    };
    return {
      id: debt.id,
      kind: debt.kind as DebtView["kind"],
      counterparty: debt.counterparty,
      notes: debt.notes,
      closed: debt.closed_at !== null,
      input,
      summary: debtSummary(input),
      payments: own.map((p) => ({ id: p.id, date: p.date, amountCents: p.amount_cents })),
    };
  });
}

export async function loadIncomeSources(supabase: Supabase): Promise<IncomeSource[]> {
  const { data, error } = await supabase.from("income_sources").select("*").order("created_at");
  if (error) throw new Error(`No se pudieron cargar los ingresos: ${error.message}`);
  return (data ?? []).map((source) => ({
    id: source.id,
    kind: source.kind as IncomeSource["kind"],
    name: source.name,
    amountCents: source.amount_cents,
    payDay: source.pay_day,
    active: source.active,
  }));
}
