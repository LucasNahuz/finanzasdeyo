import "server-only";
import { monthRange, type ISOMonth } from "@/lib/domain/dates";
import { createClient } from "@/lib/supabase/server";
import type { Movement, MovementKind } from "@/lib/types";

export type MovementFilters = {
  month: ISOMonth;
  categoryId?: string;
  paymentMethodId?: string;
  kind?: "expense" | "income";
  search?: string;
};

/** Movimientos del mes, del más nuevo al más viejo. */
export async function getMovements(filters: MovementFilters): Promise<Movement[]> {
  const supabase = await createClient();
  const { start, endExclusive } = monthRange(filters.month);

  let query = supabase
    .from("transactions")
    .select("id, kind, amount_cents, date, description, category_id, payment_method_id, installments_count, first_installment_number, statement_id")
    .gte("date", start)
    .lt("date", endExclusive)
    .order("date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1000);

  if (filters.categoryId) query = query.eq("category_id", filters.categoryId);
  if (filters.paymentMethodId) query = query.eq("payment_method_id", filters.paymentMethodId);
  if (filters.kind) query = query.eq("kind", filters.kind);
  if (filters.search) {
    // Escapamos los comodines de LIKE para buscar el texto literal.
    const escaped = filters.search.replace(/[\\%_]/g, (char) => `\\${char}`);
    query = query.ilike("description", `%${escaped}%`);
  }

  const { data, error } = await query;
  if (error) throw new Error(`No se pudieron cargar los movimientos: ${error.message}`);

  return (data ?? []).map((row) => ({
    id: row.id,
    kind: row.kind as MovementKind,
    amountCents: row.amount_cents,
    date: row.date,
    description: row.description,
    categoryId: row.category_id,
    paymentMethodId: row.payment_method_id,
    installmentsCount: row.installments_count,
    firstInstallmentNumber: row.first_installment_number,
    statementId: row.statement_id,
  }));
}
