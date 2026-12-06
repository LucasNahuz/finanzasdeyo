"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import { firstError, transactionInputSchema, type TransactionInput } from "@/lib/validation/schemas";

const idSchema = z.uuid();
const GENERIC_ERROR = "No se pudo guardar. Probá de nuevo.";

export async function createTransaction(
  input: TransactionInput,
): Promise<ActionResult<{ id: string }>> {
  const parsed = transactionInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const tx = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("transactions")
    .insert({
      kind: tx.kind,
      amount_cents: tx.amountCents,
      date: tx.date,
      category_id: tx.categoryId,
      payment_method_id: tx.paymentMethodId,
      description: tx.description,
    })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: GENERIC_ERROR };

  if (tx.paymentMethodId) {
    // Recordar el último medio usado. Si falla no es grave: el movimiento ya está guardado.
    await supabase
      .from("user_settings")
      .update({ last_payment_method_id: tx.paymentMethodId })
      .not("user_id", "is", null);
  }

  refresh();
  return { ok: true, id: data.id };
}

export async function updateTransaction(id: string, input: TransactionInput): Promise<ActionResult> {
  const parsedId = idSchema.safeParse(id);
  const parsed = transactionInputSchema.safeParse(input);
  if (!parsedId.success) return { ok: false, error: GENERIC_ERROR };
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const tx = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("transactions")
    .update({
      kind: tx.kind,
      amount_cents: tx.amountCents,
      date: tx.date,
      category_id: tx.categoryId,
      payment_method_id: tx.paymentMethodId,
      description: tx.description,
    })
    .eq("id", parsedId.data)
    .in("kind", ["expense", "income"])
    .select("id");
  if (error || !data || data.length === 0) return { ok: false, error: GENERIC_ERROR };

  refresh();
  return { ok: true };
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
