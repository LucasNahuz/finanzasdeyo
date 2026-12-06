import "server-only";
import { monthOf, monthRange, todayInBuenosAires, type ISODate } from "@/lib/domain/dates";
import { expectedIncome, type ExpectedIncome, type IncomeSource } from "@/lib/domain/income";
import { loadBills, type BillsData } from "@/lib/server/bills";
import { loadDebts, loadIncomeSources, type DebtView } from "@/lib/server/debts";
import { createClient } from "@/lib/supabase/server";

export async function getBills(): Promise<BillsData & { today: ISODate }> {
  const supabase = await createClient();
  const today = todayInBuenosAires();
  return { today, ...(await loadBills(supabase, today)) };
}

export async function getDebts(): Promise<DebtView[]> {
  return loadDebts(await createClient());
}

export type IncomeOverview = {
  today: ISODate;
  sources: IncomeSource[];
  /** Lo esperado este mes, con el cobro confirmado si ya lo registraste. */
  thisMonth: Array<ExpectedIncome & { received: { transactionId: string; amountCents: number; date: ISODate } | null }>;
};

export async function getIncome(): Promise<IncomeOverview> {
  const supabase = await createClient();
  const today = todayInBuenosAires();
  const month = monthOf(today);
  const { start, endExclusive } = monthRange(month);
  const [sources, received] = await Promise.all([
    loadIncomeSources(supabase),
    supabase
      .from("transactions")
      .select("id, income_source_id, amount_cents, date")
      .eq("kind", "income")
      .not("income_source_id", "is", null)
      .gte("date", start)
      .lt("date", endExclusive),
  ]);
  if (received.error) throw new Error(`No se pudieron cargar los cobros: ${received.error.message}`);

  return {
    today,
    sources,
    thisMonth: expectedIncome(sources, month).map((income) => {
      const tx = (received.data ?? []).find((t) => t.income_source_id === income.sourceId);
      return {
        ...income,
        received: tx ? { transactionId: tx.id, amountCents: tx.amount_cents, date: tx.date } : null,
      };
    }),
  };
}
