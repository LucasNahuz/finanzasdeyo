"use server";

import { refresh } from "next/cache";
import { todayInBuenosAires } from "@/lib/domain/dates";
import { buildSampleMovements } from "@/lib/domain/sample-data";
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

  const rows = buildSampleMovements(todayInBuenosAires())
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

  refresh();
  return { ok: true, count: rows.length };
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
