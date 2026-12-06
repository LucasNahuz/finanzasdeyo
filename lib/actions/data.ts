"use server";

import { refresh } from "next/cache";
import { addDaysISO, todayInBuenosAires } from "@/lib/domain/dates";
import { planOngoing, planPurchase, splitAmount } from "@/lib/domain/installments";
import {
  buildSampleMovements,
  SAMPLE_CARD_PURCHASES,
  SAMPLE_CARDS,
  SAMPLE_ONGOING,
} from "@/lib/domain/sample-data";
import { saveBudget, saveGoal } from "@/lib/actions/budgets";
import { saveBill, saveDebt, saveIncomeSettings } from "@/lib/actions/fixed";
import { addMonthsToDate } from "@/lib/domain/bills";
import { monthOf } from "@/lib/domain/dates";
import { saveCardPurchase } from "@/lib/server/card-purchases";
import { loadCards } from "@/lib/server/cards";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";

/** Carga movimientos de ejemplo. Solo si todavía no hay ninguno, para no mezclarlos con datos reales. */
export async function loadSampleData(): Promise<ActionResult<{ count: number }>> {
  const supabase = await createClient();

  const { count, error: countError } = await supabase
    .from("transactions")
    .select("id", { count: "exact", head: true });
  if (countError) return { ok: false, error: "No se pudo revisar tus datos." };
  if ((count ?? 0) > 0) {
    return {
      ok: false,
      error: "Ya tenés movimientos cargados. Borrá todos tus datos antes de cargar los de ejemplo.",
    };
  }

  const { error: bootstrapError } = await supabase.rpc("bootstrap_user");
  if (bootstrapError) return { ok: false, error: "No se pudieron crear las categorías." };

  // Medios de pago que usan los ejemplos.
  const { data: existing } = await supabase.from("payment_methods").select("id, name");
  const methodIds = new Map((existing ?? []).map((m) => [m.name, m.id]));
  const missing = (
    [
      { name: "Efectivo", type: "cash" },
      { name: "Mercado Pago", type: "wallet" },
      { name: "Banco", type: "bank" },
    ] as const
  ).filter((m) => !methodIds.has(m.name));
  if (missing.length > 0) {
    const { data: created, error } = await supabase
      .from("payment_methods")
      .insert(missing)
      .select("id, name");
    if (error) return { ok: false, error: "No se pudieron crear los medios de pago." };
    for (const method of created ?? []) methodIds.set(method.name, method.id);
  }

  const { data: categories } = await supabase.from("categories").select("id, name");
  const categoryIds = new Map((categories ?? []).map((c) => [c.name, c.id]));

  const today = todayInBuenosAires();
  const rows = buildSampleMovements(today)
    .filter((m) => categoryIds.has(m.category))
    .map((m) => ({
      kind: m.kind,
      amount_cents: m.amountCents,
      date: m.date,
      category_id: categoryIds.get(m.category) ?? null,
      payment_method_id: methodIds.get(m.method) ?? null,
      description: m.description,
    }));

  const { error } = await supabase.from("transactions").insert(rows);
  if (error) return { ok: false, error: "No se pudieron cargar los datos de ejemplo." };

  // Tarjetas: una propia y la de papá, con compras en cuotas y cuotas en curso.
  try {
    for (const card of SAMPLE_CARDS) {
      const { error: cardError } = await supabase.rpc("create_credit_card", {
        p_name: card.name,
        p_holder_type: card.holderType,
        p_holder_name: card.holderName as string,
        p_closing_day: card.closingDay,
        p_due_day: card.dueDay,
        p_agreed_payment_day: card.agreedPaymentDay as number,
        p_limit_cents: card.limitCents as number,
        p_color: card.color,
      });
      if (cardError) throw new Error(cardError.message);
    }
    const cards = new Map((await loadCards(supabase)).map((card) => [card.name, card]));

    for (const purchase of SAMPLE_CARD_PURCHASES) {
      const card = cards.get(purchase.card);
      if (!card) continue;
      const date = addDaysISO(today, -purchase.daysAgo);
      const plan = planPurchase(card, card.statements, date, splitAmount(purchase.totalCents, purchase.count));
      await saveCardPurchase(supabase, card, plan, {
        date,
        categoryId: categoryIds.get(purchase.category) ?? null,
        description: purchase.description,
      });
    }
    for (const ongoing of SAMPLE_ONGOING) {
      const card = cards.get(ongoing.card);
      if (!card) continue;
      await saveCardPurchase(supabase, card, planOngoing(card, card.statements, today, ongoing), {
        date: today,
        categoryId: categoryIds.get(ongoing.category) ?? null,
        description: ongoing.description,
      });
    }
  } catch {
    return { ok: false, error: "Se cargaron los movimientos, pero fallaron las tarjetas de ejemplo." };
  }

  // Sueldo, gastos fijos (con alquiler y contrato) y un préstamo.
  const month = monthOf(today);
  const bill = (name: string, estimatedCents: number, dueDay: number) => ({
    name,
    categoryId: categoryIds.get(name) ?? "",
    estimatedCents,
    dueDay,
    frequency: "monthly" as const,
    anchorMonth: month,
    paymentMethodId: methodIds.get("Banco") ?? null,
    rent: null,
  });
  const contractStart = `${addMonthsToDate(today, -4).slice(0, 7)}-01`;
  const fixed = await Promise.all([
    saveIncomeSettings({ salaryCents: 180000000, payDay: 5, aguinaldoCents: null }),
    saveBill(null, {
      ...bill("Alquiler", 45000000, 10),
      rent: {
        startDate: contractStart,
        durationMonths: 24,
        adjustEveryMonths: 6,
        indexName: "ICL",
        nextAdjustmentDate: addMonthsToDate(contractStart, 6),
      },
    }),
    saveBill(null, bill("Expensas", 9500000, 10)),
    saveBill(null, bill("Internet", 3200000, 15)),
    saveBill(null, bill("Luz", 2800000, 20)),
    saveDebt(null, {
      kind: "loan",
      counterparty: "Banco Nación",
      totalCents: null,
      plan: { installmentCents: 8500000, installmentsCount: 12, nextNumber: 5, dueDay: 12 },
      notes: null,
    }),
    saveBudget({ categoryId: categoryIds.get("Súper") ?? "", monthlyCents: 25000000 }),
    saveBudget({ categoryId: categoryIds.get("Comida y delivery") ?? "", monthlyCents: 8000000 }),
    saveBudget({ categoryId: categoryIds.get("Salidas") ?? "", monthlyCents: 6000000 }),
    saveGoal(null, {
      name: "Fondo de emergencia",
      targetCents: 300000000,
      targetDate: null,
      monthlyCents: 15000000,
    }),
  ]);
  if (fixed.some((result) => !result.ok)) {
    return { ok: false, error: "Se cargaron los movimientos y tarjetas, pero fallaron los gastos fijos." };
  }

  refresh();
  return {
    ok: true,
    count: rows.length + SAMPLE_CARD_PURCHASES.length + SAMPLE_ONGOING.length,
  };
}

/** Borra todos los datos del usuario (la cuenta queda). Vuelve a crear las categorías precargadas. */
export async function resetAllData(): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("reset_user_data");
  if (error) return { ok: false, error: "No se pudieron borrar los datos." };
  await supabase.rpc("bootstrap_user");
  refresh();
  return { ok: true };
}
