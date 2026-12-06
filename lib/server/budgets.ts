import "server-only";
import { budgetProgress, type BudgetProgress } from "@/lib/domain/budgets";
import { consumptionForMonth, type ConsumptionEntry } from "@/lib/domain/consumption";
import { monthOf, monthRange, type ISODate, type ISOMonth } from "@/lib/domain/dates";
import { goalSummary, type GoalInput, type GoalMovement, type GoalSummary } from "@/lib/domain/goals";
import type { Supabase } from "@/lib/server/cards";

/** Categoría donde se cuentan los intereses, impuestos y comisiones de los resúmenes. */
const CHARGES_CATEGORY = "Cargos de tarjeta";

/**
 * Consumo de un mes por categoría (regla de consumo: por fecha de compra, y
 * las compras en cuotas cuentan una cuota por mes).
 */
export async function loadConsumption(
  supabase: Supabase,
  month: ISOMonth,
): Promise<Map<string, number>> {
  const { start, endExclusive } = monthRange(month);
  const [plain, installments, charges] = await Promise.all([
    supabase
      .from("transactions")
      .select("amount_cents, date, category_id")
      .eq("kind", "expense")
      .is("installments_count", null)
      .gte("date", start)
      .lt("date", endExclusive)
      .limit(1000),
    supabase
      .from("installments")
      .select("amount_cents, consumption_month, transactions!inner(category_id)")
      .eq("consumption_month", start)
      .limit(1000),
    supabase
      .from("statement_charges")
      .select("amount_cents, card_statements!inner(period)")
      .eq("card_statements.period", start)
      .limit(1000),
  ]);
  const failed = plain.error ?? installments.error ?? charges.error;
  if (failed) throw new Error(`No se pudo calcular el consumo: ${failed.message}`);

  const entries: ConsumptionEntry[] = [
    ...(plain.data ?? []).map((row) => ({
      kind: "expense",
      amountCents: row.amount_cents,
      date: row.date,
      categoryId: row.category_id,
    })),
    ...(installments.data ?? []).map((row) => ({
      kind: "expense",
      amountCents: row.amount_cents,
      date: row.consumption_month,
      categoryId: row.transactions.category_id,
      installments: [{ amountCents: row.amount_cents, consumptionMonth: monthOf(row.consumption_month) }],
    })),
  ];
  const { byCategory } = consumptionForMonth(entries, month);

  const chargesCents = (charges.data ?? []).reduce((sum, row) => sum + row.amount_cents, 0);
  if (chargesCents !== 0) {
    const { data: category } = await supabase
      .from("categories")
      .select("id")
      .eq("name", CHARGES_CATEGORY)
      .eq("kind", "expense")
      .maybeSingle();
    if (category) byCategory.set(category.id, (byCategory.get(category.id) ?? 0) + chargesCents);
  }
  return byCategory;
}

export type BudgetsData = {
  month: ISOMonth;
  budgets: BudgetProgress[];
  spentByCategory: Map<string, number>;
};

export async function loadBudgets(supabase: Supabase, month: ISOMonth): Promise<BudgetsData> {
  const [budgets, spentByCategory] = await Promise.all([
    supabase.from("budgets").select("category_id, monthly_cents"),
    loadConsumption(supabase, month),
  ]);
  if (budgets.error) throw new Error(`No se pudieron cargar los presupuestos: ${budgets.error.message}`);
  return {
    month,
    spentByCategory,
    budgets: budgetProgress(
      (budgets.data ?? []).map((row) => ({ categoryId: row.category_id, monthlyCents: row.monthly_cents })),
      spentByCategory,
    ),
  };
}

export type GoalView = {
  id: string;
  name: string;
  archived: boolean;
  input: GoalInput;
  summary: GoalSummary;
  movements: Array<GoalMovement & { id: string }>;
};

export async function loadGoals(supabase: Supabase, today: ISODate): Promise<GoalView[]> {
  const [goals, movements] = await Promise.all([
    supabase.from("savings_goals").select("*").order("created_at"),
    supabase
      .from("transactions")
      .select("id, kind, amount_cents, date, savings_goal_id")
      .in("kind", ["savings_deposit", "savings_withdrawal"])
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1000),
  ]);
  const failed = goals.error ?? movements.error;
  if (failed) throw new Error(`No se pudieron cargar las metas: ${failed.message}`);

  return (goals.data ?? []).map((goal) => {
    const own = (movements.data ?? [])
      .filter((m) => m.savings_goal_id === goal.id)
      .map((m) => ({
        id: m.id,
        kind: m.kind as GoalMovement["kind"],
        amountCents: m.amount_cents,
        date: m.date,
      }));
    const input: GoalInput = {
      targetCents: goal.target_cents,
      targetDate: goal.target_date,
      monthlyCents: goal.monthly_contribution_cents,
      movements: own,
    };
    return {
      id: goal.id,
      name: goal.name,
      archived: goal.archived_at !== null,
      input,
      summary: goalSummary(input, today),
      movements: own,
    };
  });
}
