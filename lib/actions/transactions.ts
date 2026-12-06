"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { budgetAlert } from "@/lib/domain/budgets";
import { monthOf, todayInBuenosAires } from "@/lib/domain/dates";
import { installmentAmounts, planPurchase } from "@/lib/domain/installments";
import { loadConsumption } from "@/lib/server/budgets";
import { saveCardPurchase } from "@/lib/server/card-purchases";
import { loadCards, type Supabase } from "@/lib/server/cards";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import { firstError, transactionInputSchema, type TransactionInput } from "@/lib/validation/schemas";

const idSchema = z.uuid();
const GENERIC_ERROR = "No se pudo guardar. Probá de nuevo.";

type ParsedInput = z.output<typeof transactionInputSchema>;

/** Si el medio de pago es una tarjeta de crédito, la devuelve. */
async function findCard(supabase: Supabase, paymentMethodId: string | null) {
  if (!paymentMethodId) return null;
  const cards = await loadCards(supabase);
  return cards.find((card) => card.paymentMethodId === paymentMethodId) ?? null;
}

async function rememberMethod(supabase: Supabase, paymentMethodId: string | null) {
  if (!paymentMethodId) return;
  // Si falla no es grave: el movimiento ya está guardado.
  await supabase
    .from("user_settings")
    .update({ last_payment_method_id: paymentMethodId })
    .not("user_id", "is", null);
}

function plainRow(tx: ParsedInput) {
  return {
    kind: tx.kind,
    amount_cents: tx.amountCents,
    date: tx.date,
    category_id: tx.categoryId,
    payment_method_id: tx.paymentMethodId,
    description: tx.description,
  };
}

/** Compra con tarjeta: calcula las cuotas con el dominio y guarda todo junto. */
async function saveWithCard(
  supabase: Supabase,
  card: NonNullable<Awaited<ReturnType<typeof findCard>>>,
  tx: ParsedInput,
  replaceId: string | null,
) {
  const count = tx.installments?.count ?? 1;
  const amounts = installmentAmounts(
    tx.installments?.mode === "installment"
      ? { mode: "installment", installmentCents: tx.amountCents, count }
      : { mode: "total", totalCents: tx.amountCents, count },
  );
  const plan = planPurchase(card, card.statements, tx.date, amounts);
  return saveCardPurchase(supabase, card, plan, {
    replaceId,
    date: tx.date,
    categoryId: tx.categoryId,
    description: tx.description,
  });
}

export type BudgetNotice = { level: "warn" | "over"; percent: number };

/** Consumo del mes actual en la categoría, solo si tiene presupuesto. */
async function budgetState(
  supabase: Supabase,
  tx: { kind: string; categoryId: string | null },
): Promise<{ monthlyCents: number; spentCents: number } | null> {
  if (tx.kind !== "expense" || !tx.categoryId) return null;
  const { data: budget } = await supabase
    .from("budgets")
    .select("monthly_cents")
    .eq("category_id", tx.categoryId)
    .maybeSingle();
  if (!budget) return null;
  const spent = await loadConsumption(supabase, monthOf(todayInBuenosAires()));
  return { monthlyCents: budget.monthly_cents, spentCents: spent.get(tx.categoryId) ?? 0 };
}

export async function createTransaction(
  input: TransactionInput,
): Promise<ActionResult<{ id: string; budget?: BudgetNotice }>> {
  const parsed = transactionInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const tx = parsed.data;

  const supabase = await createClient();
  try {
    const before = await budgetState(supabase, tx).catch(() => null);
    const card = tx.kind === "expense" ? await findCard(supabase, tx.paymentMethodId) : null;
    let id: string;
    if (card) {
      id = await saveWithCard(supabase, card, tx, null);
    } else {
      const { data, error } = await supabase
        .from("transactions")
        .insert(plainRow(tx))
        .select("id")
        .single();
      if (error || !data) return { ok: false, error: GENERIC_ERROR };
      id = data.id;
    }
    await rememberMethod(supabase, tx.paymentMethodId);
    // Aviso de presupuesto: solo si este gasto cruzó el 80% o el 100%.
    let budget: BudgetNotice | undefined;
    if (before) {
      const after = await budgetState(supabase, tx).catch(() => null);
      const level = after ? budgetAlert(before.spentCents, after.spentCents, after.monthlyCents) : null;
      if (after && level) {
        budget = { level, percent: Math.round((after.spentCents / after.monthlyCents) * 100) };
      }
    }
    refresh();
    return { ok: true, id, budget };
  } catch {
    return { ok: false, error: GENERIC_ERROR };
  }
}

export async function updateTransaction(id: string, input: TransactionInput): Promise<ActionResult> {
  const parsedId = idSchema.safeParse(id);
  const parsed = transactionInputSchema.safeParse(input);
  if (!parsedId.success) return { ok: false, error: GENERIC_ERROR };
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const tx = parsed.data;

  const supabase = await createClient();
  try {
    const { data: current } = await supabase
      .from("transactions")
      .select("id, kind, installments_count, first_installment_number")
      .eq("id", parsedId.data)
      .maybeSingle();
    if (!current || (current.kind !== "expense" && current.kind !== "income")) {
      return { ok: false, error: GENERIC_ERROR };
    }
    if ((current.first_installment_number ?? 1) > 1) {
      return { ok: false, error: "Las cuotas en curso no se editan: borralas y cargalas de nuevo." };
    }

    const wasCard = current.installments_count !== null;
    const card = tx.kind === "expense" ? await findCard(supabase, tx.paymentMethodId) : null;

    if (card) {
      // Con tarjeta siempre se reemplaza la compra entera, así las cuotas quedan consistentes.
      await saveWithCard(supabase, card, tx, current.id);
    } else if (wasCard) {
      // Pasó de tarjeta a otro medio: primero creamos el nuevo y después borramos la compra vieja.
      const { error } = await supabase.from("transactions").insert(plainRow(tx));
      if (error) return { ok: false, error: GENERIC_ERROR };
      await supabase.from("transactions").delete().eq("id", current.id);
    } else {
      const { error } = await supabase.from("transactions").update(plainRow(tx)).eq("id", current.id);
      if (error) return { ok: false, error: GENERIC_ERROR };
    }

    refresh();
    return { ok: true };
  } catch {
    return { ok: false, error: GENERIC_ERROR };
  }
}

export async function deleteTransaction(id: string): Promise<ActionResult> {
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, error: "No se pudo borrar." };

  const supabase = await createClient();
  // Las cuotas de una compra se borran en cascada (FK on delete cascade).
  const { error } = await supabase.from("transactions").delete().eq("id", parsedId.data);
  if (error) return { ok: false, error: "No se pudo borrar. Probá de nuevo." };

  refresh();
  return { ok: true };
}
