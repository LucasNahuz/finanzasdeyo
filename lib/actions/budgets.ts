"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { todayInBuenosAires } from "@/lib/domain/dates";
import { loadGoals } from "@/lib/server/budgets";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import {
  budgetInputSchema,
  firstError,
  goalInputSchema,
  goalMovementSchema,
  type BudgetInput,
  type GoalInputForm,
  type GoalMovementInput,
} from "@/lib/validation/schemas";

const idSchema = z.uuid();
const GENERIC_ERROR = "No se pudo guardar. Probá de nuevo.";
const validId = (id: string) => idSchema.safeParse(id).success;

/** Crea o actualiza el presupuesto mensual de una categoría (hay uno por categoría). */
export async function saveBudget(input: BudgetInput): Promise<ActionResult> {
  const parsed = budgetInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase
    .from("budgets")
    .upsert(
      { category_id: parsed.data.categoryId, monthly_cents: parsed.data.monthlyCents },
      { onConflict: "category_id" },
    );
  if (error) return { ok: false, error: GENERIC_ERROR };
  refresh();
  return { ok: true };
}

export async function deleteBudget(categoryId: string): Promise<ActionResult> {
  if (!validId(categoryId)) return { ok: false, error: GENERIC_ERROR };
  const supabase = await createClient();
  const { error } = await supabase.from("budgets").delete().eq("category_id", categoryId);
  if (error) return { ok: false, error: "No se pudo quitar el presupuesto." };
  refresh();
  return { ok: true };
}

export async function saveGoal(id: string | null, input: GoalInputForm): Promise<ActionResult> {
  const parsed = goalInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  if (id !== null && !validId(id)) return { ok: false, error: GENERIC_ERROR };
  const supabase = await createClient();
  const row = {
    name: parsed.data.name,
    target_cents: parsed.data.targetCents,
    target_date: parsed.data.targetDate,
    monthly_contribution_cents: parsed.data.monthlyCents,
  };
  const { error } =
    id === null
      ? await supabase.from("savings_goals").insert(row)
      : await supabase.from("savings_goals").update(row).eq("id", id);
  if (error) return { ok: false, error: GENERIC_ERROR };
  refresh();
  return { ok: true };
}

export async function setGoalArchived(id: string, archived: boolean): Promise<ActionResult> {
  if (!validId(id)) return { ok: false, error: GENERIC_ERROR };
  const supabase = await createClient();
  const { error } = await supabase
    .from("savings_goals")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("id", id);
  if (error) return { ok: false, error: GENERIC_ERROR };
  refresh();
  return { ok: true };
}

/** Aporte o retiro de una meta. Es plata que se mueve, no un gasto ni un ingreso. */
export async function addGoalMovement(goalId: string, input: GoalMovementInput): Promise<ActionResult> {
  const parsed = goalMovementSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  if (!validId(goalId)) return { ok: false, error: GENERIC_ERROR };
  const supabase = await createClient();

  const goal = (await loadGoals(supabase, todayInBuenosAires())).find((g) => g.id === goalId);
  if (!goal) return { ok: false, error: "No se encontró la meta." };
  const withdrawal = parsed.data.kind === "savings_withdrawal";
  if (withdrawal && parsed.data.amountCents > goal.summary.savedCents) {
    return { ok: false, error: "No podés retirar más de lo que tenés ahorrado en esta meta." };
  }
  const { data: method } = await supabase
    .from("payment_methods")
    .select("type")
    .eq("id", parsed.data.paymentMethodId)
    .maybeSingle();
  if (!method || method.type === "credit_card") {
    return { ok: false, error: "Elegí una cuenta, billetera o efectivo." };
  }

  const { error } = await supabase.from("transactions").insert({
    kind: parsed.data.kind,
    amount_cents: parsed.data.amountCents,
    date: parsed.data.date,
    payment_method_id: parsed.data.paymentMethodId,
    savings_goal_id: goalId,
    description: withdrawal ? `Retiro de ${goal.name}` : `Aporte a ${goal.name}`,
  });
  if (error) return { ok: false, error: GENERIC_ERROR };
  refresh();
  return { ok: true };
}
