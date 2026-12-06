"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import {
  categoryInputSchema,
  firstError,
  paymentMethodInputSchema,
  type CategoryInput,
  type PaymentMethodInput,
} from "@/lib/validation/schemas";

const idSchema = z.uuid();
const DUPLICATE = "23505";

export async function saveCategory(id: string | null, input: CategoryInput): Promise<ActionResult> {
  const parsed = categoryInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  if (id !== null && !idSchema.safeParse(id).success) return { ok: false, error: "Categoría inválida." };

  const supabase = await createClient();
  const { name, icon, color, kind } = parsed.data;
  const { error } =
    id === null
      ? await supabase.from("categories").insert({ name, icon, color, kind, sort_order: 100 })
      : // El tipo (gasto/ingreso) no se cambia: ya puede tener movimientos.
        await supabase.from("categories").update({ name, icon, color }).eq("id", id);

  if (error) {
    return {
      ok: false,
      error:
        error.code === DUPLICATE
          ? "Ya tenés una categoría con ese nombre."
          : "No se pudo guardar la categoría.",
    };
  }
  refresh();
  return { ok: true };
}

export async function setCategoryArchived(id: string, archived: boolean): Promise<ActionResult> {
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Categoría inválida." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("categories")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("id", id);
  if (error) return { ok: false, error: "No se pudo actualizar la categoría." };
  refresh();
  return { ok: true };
}

export async function savePaymentMethod(
  id: string | null,
  input: PaymentMethodInput,
): Promise<ActionResult> {
  const parsed = paymentMethodInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  if (id !== null && !idSchema.safeParse(id).success) return { ok: false, error: "Medio inválido." };

  const supabase = await createClient();
  const { name, type } = parsed.data;
  const { error } =
    id === null
      ? await supabase.from("payment_methods").insert({ name, type })
      : await supabase
          .from("payment_methods")
          .update({ name, type })
          .eq("id", id)
          .neq("type", "credit_card");
  if (error) return { ok: false, error: "No se pudo guardar el medio de pago." };
  refresh();
  return { ok: true };
}

export async function setPaymentMethodArchived(id: string, archived: boolean): Promise<ActionResult> {
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Medio inválido." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("payment_methods")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("id", id);
  if (error) return { ok: false, error: "No se pudo actualizar el medio de pago." };
  refresh();
  return { ok: true };
}
