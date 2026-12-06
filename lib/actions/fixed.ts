"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { addMonthsToDate } from "@/lib/domain/bills";
import { monthOf, todayInBuenosAires } from "@/lib/domain/dates";
import { firstMonthFor } from "@/lib/domain/debts";
import { planPurchase } from "@/lib/domain/installments";
import { dayInMonth } from "@/lib/domain/statements";
import { saveCardPurchase } from "@/lib/server/card-purchases";
import { loadCards } from "@/lib/server/cards";
import { loadDebts } from "@/lib/server/debts";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import {
  billInputSchema,
  billPaymentSchema,
  debtInputSchema,
  firstError,
  incomeConfirmSchema,
  incomeSettingsSchema,
  rentAdjustmentSchema,
  type BillInput,
  type BillPaymentInput,
  type DebtInput,
  type IncomeConfirmInput,
  type IncomeSettingsInput,
  type RentAdjustmentInput,
} from "@/lib/validation/schemas";

const idSchema = z.uuid();
const GENERIC_ERROR = "No se pudo guardar. Probá de nuevo.";
const validId = (id: string) => idSchema.safeParse(id).success;

// ---------------------------------------------------------------------------
// Gastos fijos
// ---------------------------------------------------------------------------

export async function saveBill(id: string | null, input: BillInput): Promise<ActionResult> {
  const parsed = billInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  if (id !== null && !validId(id)) return { ok: false, error: GENERIC_ERROR };
  const bill = parsed.data;
  const supabase = await createClient();

  const row = {
    name: bill.name,
    category_id: bill.categoryId,
    estimated_cents: bill.estimatedCents,
    due_day: bill.dueDay,
    frequency: bill.frequency,
    anchor_month: `${bill.anchorMonth}-01`,
    payment_method_id: bill.paymentMethodId,
  };

  let billId = id;
  if (billId === null) {
    const { data, error } = await supabase.from("recurring_bills").insert(row).select("id").single();
    if (error || !data) return { ok: false, error: GENERIC_ERROR };
    billId = data.id;
  } else {
    const { error } = await supabase.from("recurring_bills").update(row).eq("id", billId);
    if (error) return { ok: false, error: GENERIC_ERROR };

    // El monto y el día nuevos aplican a lo que todavía no se pagó, de este mes en adelante.
    const currentMonth = monthOf(todayInBuenosAires());
    const { data: pending } = await supabase
      .from("bill_occurrences")
      .select("id, period")
      .eq("bill_id", billId)
      .eq("status", "pending")
      .gte("period", `${currentMonth}-01`);
    const { data: paid } = await supabase
      .from("transactions")
      .select("bill_occurrence_id")
      .in("bill_occurrence_id", (pending ?? []).map((o) => o.id));
    const paidIds = new Set((paid ?? []).map((p) => p.bill_occurrence_id));
    for (const occurrence of pending ?? []) {
      if (paidIds.has(occurrence.id)) continue;
      await supabase
        .from("bill_occurrences")
        .update({
          estimated_cents: bill.estimatedCents,
          due_date: dayInMonth(monthOf(occurrence.period), bill.dueDay),
        })
        .eq("id", occurrence.id);
    }
  }

  if (bill.rent) {
    const { error } = await supabase.from("rent_contracts").upsert(
      {
        bill_id: billId,
        start_date: bill.rent.startDate,
        duration_months: bill.rent.durationMonths,
        adjust_every_months: bill.rent.adjustEveryMonths,
        index_name: bill.rent.indexName || null,
        next_adjustment_date: bill.rent.nextAdjustmentDate,
      },
      { onConflict: "bill_id" },
    );
    if (error) return { ok: false, error: "Se guardó el gasto, pero no los datos del contrato." };
  } else if (id !== null) {
    await supabase.from("rent_contracts").delete().eq("bill_id", billId);
  }

  refresh();
  return { ok: true };
}

export async function setBillActive(id: string, active: boolean): Promise<ActionResult> {
  if (!validId(id)) return { ok: false, error: GENERIC_ERROR };
  const supabase = await createClient();
  const { error } = await supabase.from("recurring_bills").update({ active }).eq("id", id);
  if (error) return { ok: false, error: GENERIC_ERROR };
  refresh();
  return { ok: true };
}

/**
 * Pagar un gasto fijo con el monto real. Crea el movimiento; si se paga con tarjeta
 * (débito automático), el gasto va al resumen que corresponda en lugar de salir de caja.
 */
export async function payBill(occurrenceId: string, input: BillPaymentInput): Promise<ActionResult> {
  const parsed = billPaymentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  if (!validId(occurrenceId)) return { ok: false, error: GENERIC_ERROR };
  const payment = parsed.data;
  const supabase = await createClient();

  try {
    const { data: occurrence } = await supabase
      .from("bill_occurrences")
      .select("id, recurring_bills(name, category_id)")
      .eq("id", occurrenceId)
      .maybeSingle();
    if (!occurrence?.recurring_bills) return { ok: false, error: "No se encontró el vencimiento." };

    const { count } = await supabase
      .from("transactions")
      .select("id", { count: "exact", head: true })
      .eq("bill_occurrence_id", occurrenceId);
    if ((count ?? 0) > 0) return { ok: false, error: "Ese vencimiento ya está pagado." };

    const bill = occurrence.recurring_bills;
    const card = (await loadCards(supabase)).find((c) => c.paymentMethodId === payment.paymentMethodId);
    if (card) {
      const plan = planPurchase(card, card.statements, payment.date, [payment.amountCents]);
      await saveCardPurchase(supabase, card, plan, {
        date: payment.date,
        categoryId: bill.category_id,
        description: bill.name,
        billOccurrenceId: occurrenceId,
      });
    } else {
      const { error } = await supabase.from("transactions").insert({
        kind: "expense",
        amount_cents: payment.amountCents,
        date: payment.date,
        category_id: bill.category_id,
        payment_method_id: payment.paymentMethodId,
        description: bill.name,
        bill_occurrence_id: occurrenceId,
      });
      if (error) return { ok: false, error: GENERIC_ERROR };
    }
    await supabase.from("bill_occurrences").update({ status: "pending" }).eq("id", occurrenceId);
    refresh();
    return { ok: true };
  } catch {
    return { ok: false, error: GENERIC_ERROR };
  }
}

/** "Este mes no lo pago": saca la obligación de los pendientes (o la vuelve a poner). */
export async function setOccurrenceSkipped(id: string, skipped: boolean): Promise<ActionResult> {
  if (!validId(id)) return { ok: false, error: GENERIC_ERROR };
  const supabase = await createClient();
  const { error } = await supabase
    .from("bill_occurrences")
    .update({ status: skipped ? "skipped" : "pending" })
    .eq("id", id);
  if (error) return { ok: false, error: GENERIC_ERROR };
  refresh();
  return { ok: true };
}

/** Ajuste del alquiler: guarda el historial y actualiza el monto de ahí en adelante. */
export async function adjustRent(billId: string, input: RentAdjustmentInput): Promise<ActionResult> {
  const parsed = rentAdjustmentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  if (!validId(billId)) return { ok: false, error: GENERIC_ERROR };
  const { newCents, effectiveDate } = parsed.data;
  const supabase = await createClient();

  const [{ data: bill }, { data: contract }] = await Promise.all([
    supabase.from("recurring_bills").select("id, estimated_cents").eq("id", billId).maybeSingle(),
    supabase
      .from("rent_contracts")
      .select("id, adjust_every_months, next_adjustment_date")
      .eq("bill_id", billId)
      .maybeSingle(),
  ]);
  if (!bill || !contract) return { ok: false, error: "Ese gasto no tiene contrato de alquiler." };

  const { error } = await supabase.from("rent_adjustments").insert({
    contract_id: contract.id,
    effective_date: effectiveDate,
    previous_cents: bill.estimated_cents,
    new_cents: newCents,
  });
  if (error) return { ok: false, error: GENERIC_ERROR };

  await supabase.from("recurring_bills").update({ estimated_cents: newCents }).eq("id", billId);
  // Lo pendiente desde el mes del ajuste pasa al monto nuevo.
  const { data: pending } = await supabase
    .from("bill_occurrences")
    .select("id")
    .eq("bill_id", billId)
    .eq("status", "pending")
    .gte("period", `${monthOf(effectiveDate)}-01`);
  const ids = (pending ?? []).map((o) => o.id);
  if (ids.length > 0) {
    const { data: paid } = await supabase
      .from("transactions")
      .select("bill_occurrence_id")
      .in("bill_occurrence_id", ids);
    const paidIds = new Set((paid ?? []).map((p) => p.bill_occurrence_id));
    const unpaid = ids.filter((occurrenceId) => !paidIds.has(occurrenceId));
    if (unpaid.length > 0) {
      await supabase.from("bill_occurrences").update({ estimated_cents: newCents }).in("id", unpaid);
    }
  }
  await supabase
    .from("rent_contracts")
    .update({
      next_adjustment_date: addMonthsToDate(
        contract.next_adjustment_date ?? effectiveDate,
        contract.adjust_every_months,
      ),
    })
    .eq("id", contract.id);

  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Deudas y préstamos
// ---------------------------------------------------------------------------

export async function saveDebt(id: string | null, input: DebtInput): Promise<ActionResult> {
  const parsed = debtInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  if (id !== null && !validId(id)) return { ok: false, error: GENERIC_ERROR };
  const debt = parsed.data;
  const supabase = await createClient();
  const today = todayInBuenosAires();

  // Al editar, las cuotas ya pagadas en la app no se cuentan dos veces.
  const paidInApp =
    id === null
      ? 0
      : ((await loadDebts(supabase)).find((d) => d.id === id)?.payments.length ?? 0);

  const plan = debt.plan;
  const firstMonth = plan ? firstMonthFor(today, plan.dueDay, plan.nextNumber) : null;
  const row = {
    kind: debt.kind,
    counterparty: debt.counterparty,
    total_cents: debt.kind === "personal" ? debt.totalCents : null,
    installment_cents: plan?.installmentCents ?? null,
    installments_count: plan?.installmentsCount ?? null,
    installments_paid: plan ? Math.max(plan.nextNumber - 1 - paidInApp, 0) : 0,
    due_day: plan?.dueDay ?? null,
    start_date: plan && firstMonth ? dayInMonth(firstMonth, plan.dueDay) : null,
    notes: debt.notes || null,
  };

  const { error } =
    id === null
      ? await supabase.from("debts").insert(row)
      : await supabase.from("debts").update(row).eq("id", id);
  if (error) return { ok: false, error: GENERIC_ERROR };
  refresh();
  return { ok: true };
}

/** Pago de una cuota o de parte de una deuda. Es un movimiento de tipo pago, no un gasto. */
export async function payDebt(debtId: string, input: BillPaymentInput): Promise<ActionResult> {
  const parsed = billPaymentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  if (!validId(debtId)) return { ok: false, error: GENERIC_ERROR };
  const supabase = await createClient();

  const debt = (await loadDebts(supabase)).find((d) => d.id === debtId);
  if (!debt) return { ok: false, error: "No se encontró la deuda." };
  if (debt.summary.remainingCents <= 0) return { ok: false, error: "Esa deuda ya está saldada." };
  if (!debt.input.plan && parsed.data.amountCents > debt.summary.remainingCents) {
    return { ok: false, error: "El pago es mayor a lo que falta pagar." };
  }
  const { data: method } = await supabase
    .from("payment_methods")
    .select("type")
    .eq("id", parsed.data.paymentMethodId)
    .maybeSingle();
  if (!method || method.type === "credit_card") {
    return { ok: false, error: "Elegí una cuenta, billetera o efectivo para pagar." };
  }

  const next = debt.summary.next;
  const { error } = await supabase.from("transactions").insert({
    kind: "debt_payment",
    amount_cents: parsed.data.amountCents,
    date: parsed.data.date,
    payment_method_id: parsed.data.paymentMethodId,
    debt_id: debtId,
    description: next
      ? `${debt.counterparty} · cuota ${next.number} de ${debt.summary.installmentsCount}`
      : `Pago a ${debt.counterparty}`,
  });
  if (error) return { ok: false, error: GENERIC_ERROR };
  refresh();
  return { ok: true };
}

export async function setDebtClosed(id: string, closed: boolean): Promise<ActionResult> {
  if (!validId(id)) return { ok: false, error: GENERIC_ERROR };
  const supabase = await createClient();
  const { error } = await supabase
    .from("debts")
    .update({ closed_at: closed ? new Date().toISOString() : null })
    .eq("id", id);
  if (error) return { ok: false, error: GENERIC_ERROR };
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Ingresos
// ---------------------------------------------------------------------------

export async function saveIncomeSettings(input: IncomeSettingsInput): Promise<ActionResult> {
  const parsed = incomeSettingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const { salaryCents, payDay, aguinaldoCents } = parsed.data;
  const supabase = await createClient();

  const { data: sources, error: readError } = await supabase.from("income_sources").select("id, kind");
  if (readError) return { ok: false, error: GENERIC_ERROR };
  const salary = sources?.find((s) => s.kind === "salary");
  const aguinaldo = sources?.find((s) => s.kind === "aguinaldo");

  const salaryRow = { kind: "salary", name: "Sueldo", amount_cents: salaryCents, pay_day: payDay, active: true };
  const aguinaldoRow = { kind: "aguinaldo", name: "Aguinaldo", amount_cents: aguinaldoCents, active: true };
  const results = await Promise.all([
    salary
      ? supabase.from("income_sources").update(salaryRow).eq("id", salary.id)
      : supabase.from("income_sources").insert(salaryRow),
    aguinaldo
      ? supabase.from("income_sources").update(aguinaldoRow).eq("id", aguinaldo.id)
      : supabase.from("income_sources").insert(aguinaldoRow),
  ]);
  if (results.some((r) => r.error)) return { ok: false, error: GENERIC_ERROR };
  refresh();
  return { ok: true };
}

/** "¿Cobraste?": confirma el monto real y crea el ingreso. */
export async function confirmIncome(
  sourceId: string,
  input: Omit<IncomeConfirmInput, "sourceId">,
): Promise<ActionResult> {
  const parsed = incomeConfirmSchema.safeParse({ ...input, sourceId });
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();

  const { data: source } = await supabase
    .from("income_sources")
    .select("id, kind, name")
    .eq("id", parsed.data.sourceId)
    .maybeSingle();
  if (!source) return { ok: false, error: "No se encontró el ingreso." };

  const categoryName = source.kind === "aguinaldo" ? "Aguinaldo" : "Sueldo";
  const { data: category } = await supabase
    .from("categories")
    .select("id")
    .eq("kind", "income")
    .eq("name", categoryName)
    .maybeSingle();

  const { error } = await supabase.from("transactions").insert({
    kind: "income",
    amount_cents: parsed.data.amountCents,
    date: parsed.data.date,
    category_id: category?.id ?? null,
    payment_method_id: parsed.data.paymentMethodId,
    description: source.name,
    income_source_id: source.id,
  });
  if (error) return { ok: false, error: GENERIC_ERROR };
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Onboarding
// ---------------------------------------------------------------------------

export async function completeOnboarding(): Promise<void> {
  const supabase = await createClient();
  await supabase
    .from("user_settings")
    .update({ onboarding_completed_at: new Date().toISOString() })
    .not("user_id", "is", null);
  redirect("/");
}
