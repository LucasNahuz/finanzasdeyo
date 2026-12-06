import "server-only";
import type { ExportRow } from "@/lib/domain/export";
import type { Supabase } from "@/lib/server/cards";

const PAGE = 1000;

/** Todos los movimientos, del más nuevo al más viejo (PostgREST devuelve de a 1000). */
export async function loadAllMovements(supabase: Supabase): Promise<ExportRow[]> {
  const [categories, methods] = await Promise.all([
    supabase.from("categories").select("id, name"),
    supabase.from("payment_methods").select("id, name"),
  ]);
  const failed = categories.error ?? methods.error;
  if (failed) throw new Error(failed.message);
  const categoryName = new Map((categories.data ?? []).map((c) => [c.id, c.name]));
  const methodName = new Map((methods.data ?? []).map((m) => [m.id, m.name]));

  const rows: ExportRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("transactions")
      .select("id, kind, amount_cents, date, category_id, payment_method_id, description, installments_count")
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    for (const tx of data ?? []) {
      rows.push({
        date: tx.date,
        kind: tx.kind,
        amountCents: tx.amount_cents,
        category: tx.category_id ? (categoryName.get(tx.category_id) ?? null) : null,
        paymentMethod: tx.payment_method_id ? (methodName.get(tx.payment_method_id) ?? null) : null,
        description: tx.description,
        installmentsCount: tx.installments_count,
      });
    }
    if (!data || data.length < PAGE) break;
  }
  return rows;
}

/** Tablas del backup, con la columna por la que se ordenan para paginar de forma estable. */
const BACKUP_TABLES = [
  ["categories", "id"],
  ["payment_methods", "id"],
  ["credit_cards", "id"],
  ["card_statements", "id"],
  ["statement_charges", "id"],
  ["recurring_bills", "id"],
  ["bill_occurrences", "id"],
  ["rent_contracts", "id"],
  ["rent_adjustments", "id"],
  ["debts", "id"],
  ["income_sources", "id"],
  ["budgets", "id"],
  ["savings_goals", "id"],
  ["transactions", "id"],
  ["installments", "id"],
  ["user_settings", "user_id"],
] as const;

export type Backup = {
  app: "finanzasdeyo";
  version: 1;
  exportedAt: string;
  note: string;
  tables: Record<string, unknown[]>;
};

/**
 * Copia completa de tus datos, tabla por tabla, tal como están en la base.
 * No incluye las suscripciones de notificaciones (son claves de cada dispositivo).
 */
export async function loadBackup(supabase: Supabase): Promise<Backup> {
  const tables: Record<string, unknown[]> = {};
  for (const [table, key] of BACKUP_TABLES) {
    const rows: unknown[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase
        .from(table)
        .select("*")
        .order(key as "id")
        .range(from, from + PAGE - 1);
      if (error) throw new Error(`${table}: ${error.message}`);
      rows.push(...(data ?? []));
      if (!data || data.length < PAGE) break;
    }
    tables[table] = rows;
  }
  return {
    app: "finanzasdeyo",
    version: 1,
    exportedAt: new Date().toISOString(),
    note: "Montos en centavos. Las fechas 'mes' (period, consumption_month, anchor_month) son el día 1 de ese mes.",
    tables,
  };
}
