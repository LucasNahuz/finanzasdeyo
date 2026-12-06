import "server-only";
import {
  adjustmentPercent,
  billOccurrences,
  contractEndDate,
  occurrenceStatus,
  type BillFrequency,
  type OccurrenceStatus,
} from "@/lib/domain/bills";
import { addMonthsISO, monthOf, type ISODate, type ISOMonth } from "@/lib/domain/dates";
import type { Supabase } from "@/lib/server/cards";

export type RentView = {
  contractId: string;
  startDate: ISODate;
  endDate: ISODate;
  durationMonths: number;
  adjustEveryMonths: number;
  indexName: string | null;
  nextAdjustmentDate: ISODate | null;
  adjustments: Array<{
    id: string;
    effectiveDate: ISODate;
    previousCents: number;
    newCents: number;
    percent: number;
  }>;
};

export type BillView = {
  id: string;
  name: string;
  categoryId: string;
  estimatedCents: number;
  dueDay: number;
  frequency: BillFrequency;
  anchorMonth: ISOMonth;
  paymentMethodId: string | null;
  active: boolean;
  rent: RentView | null;
};

export type OccurrenceView = {
  id: string;
  billId: string;
  period: ISOMonth;
  dueDate: ISODate;
  estimatedCents: number;
  status: OccurrenceStatus;
  payment: {
    transactionId: string;
    amountCents: number;
    date: ISODate;
    paymentMethodId: string | null;
  } | null;
};

export type BillsData = { bills: BillView[]; occurrences: OccurrenceView[] };

/**
 * Gastos fijos con sus obligaciones. Crea las obligaciones que falten del mes
 * pasado, este y el próximo (es idempotente).
 */
export async function loadBills(supabase: Supabase, today: ISODate): Promise<BillsData> {
  const [bills, contracts, adjustments] = await Promise.all([
    supabase.from("recurring_bills").select("*").order("due_day").order("name"),
    supabase.from("rent_contracts").select("*"),
    supabase.from("rent_adjustments").select("*").order("effective_date", { ascending: false }),
  ]);
  const failed = bills.error ?? contracts.error ?? adjustments.error;
  if (failed) throw new Error(`No se pudieron cargar los gastos fijos: ${failed.message}`);

  const views: BillView[] = (bills.data ?? []).map((bill) => {
    const contract = (contracts.data ?? []).find((c) => c.bill_id === bill.id);
    return {
      id: bill.id,
      name: bill.name,
      categoryId: bill.category_id,
      estimatedCents: bill.estimated_cents,
      dueDay: bill.due_day,
      frequency: bill.frequency as BillFrequency,
      anchorMonth: monthOf(bill.anchor_month),
      paymentMethodId: bill.payment_method_id,
      active: bill.active,
      rent: contract
        ? {
            contractId: contract.id,
            startDate: contract.start_date,
            endDate: contractEndDate(contract.start_date, contract.duration_months),
            durationMonths: contract.duration_months,
            adjustEveryMonths: contract.adjust_every_months,
            indexName: contract.index_name,
            nextAdjustmentDate: contract.next_adjustment_date,
            adjustments: (adjustments.data ?? [])
              .filter((a) => a.contract_id === contract.id)
              .map((a) => ({
                id: a.id,
                effectiveDate: a.effective_date,
                previousCents: a.previous_cents,
                newCents: a.new_cents,
                percent: adjustmentPercent(a.previous_cents, a.new_cents),
              })),
          }
        : null,
    };
  });

  const current = monthOf(today);
  const from = addMonthsISO(current, -1);
  const to = addMonthsISO(current, 1);

  const readOccurrences = () =>
    supabase
      .from("bill_occurrences")
      .select("id, bill_id, period, due_date, estimated_cents, status")
      .gte("period", `${from}-01`)
      .order("due_date");

  let { data: rows, error } = await readOccurrences();
  if (error) throw new Error(`No se pudieron cargar los vencimientos: ${error.message}`);

  const existing = new Set((rows ?? []).map((row) => `${row.bill_id}|${monthOf(row.period)}`));
  const missing = views
    .filter((bill) => bill.active)
    .flatMap((bill) =>
      billOccurrences(bill, from, to)
        .filter((occurrence) => !existing.has(`${bill.id}|${occurrence.period}`))
        .map((occurrence) => ({
          bill_id: bill.id,
          period: `${occurrence.period}-01`,
          due_date: occurrence.dueDate,
          estimated_cents: bill.estimatedCents,
        })),
    );
  if (missing.length > 0) {
    const { error: insertError } = await supabase
      .from("bill_occurrences")
      .upsert(missing, { onConflict: "bill_id,period", ignoreDuplicates: true });
    if (insertError) throw new Error(`No se pudieron crear los vencimientos: ${insertError.message}`);
    ({ data: rows, error } = await readOccurrences());
    if (error) throw new Error(`No se pudieron cargar los vencimientos: ${error.message}`);
  }

  const ids = (rows ?? []).map((row) => row.id);
  const { data: payments, error: paymentsError } =
    ids.length > 0
      ? await supabase
          .from("transactions")
          .select("id, amount_cents, date, bill_occurrence_id, payment_method_id")
          .in("bill_occurrence_id", ids)
      : { data: [], error: null };
  if (paymentsError) throw new Error(`No se pudieron cargar los pagos: ${paymentsError.message}`);
  const paymentByOccurrence = new Map((payments ?? []).map((p) => [p.bill_occurrence_id, p]));

  return {
    bills: views,
    occurrences: (rows ?? []).map((row) => {
      const payment = paymentByOccurrence.get(row.id);
      return {
        id: row.id,
        billId: row.bill_id,
        period: monthOf(row.period),
        dueDate: row.due_date,
        estimatedCents: row.estimated_cents,
        status: occurrenceStatus(
          { dueDate: row.due_date, skipped: row.status === "skipped", paid: Boolean(payment) },
          today,
        ),
        payment: payment
          ? {
              transactionId: payment.id,
              amountCents: payment.amount_cents,
              date: payment.date,
              paymentMethodId: payment.payment_method_id,
            }
          : null,
      };
    }),
  };
}
