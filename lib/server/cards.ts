import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { monthOf, type ISOMonth } from "@/lib/domain/dates";
import { defaultStatementDates } from "@/lib/domain/statements";
import type { Database } from "@/lib/supabase/database.types";
import type { CardInfo } from "@/lib/types";

export type Supabase = SupabaseClient<Database>;

const toPeriodDate = (period: ISOMonth) => `${period}-01`;

/** Todas las tarjetas con sus resúmenes ya creados. */
export async function loadCards(supabase: Supabase): Promise<CardInfo[]> {
  const [cards, statements] = await Promise.all([
    supabase
      .from("credit_cards")
      .select(
        "id, payment_method_id, holder_type, holder_name, closing_day, due_day, agreed_payment_day, limit_cents, color, payment_methods(name, archived_at)",
      )
      .order("created_at"),
    supabase
      .from("card_statements")
      .select("id, card_id, period, closing_date, due_date, dates_edited")
      .order("period"),
  ]);
  const failed = cards.error ?? statements.error;
  if (failed) throw new Error(`No se pudieron cargar las tarjetas: ${failed.message}`);

  return (cards.data ?? []).map((card) => ({
    id: card.id,
    paymentMethodId: card.payment_method_id,
    name: card.payment_methods?.name ?? "Tarjeta",
    holderType: card.holder_type as CardInfo["holderType"],
    holderName: card.holder_name,
    closingDay: card.closing_day,
    dueDay: card.due_day,
    agreedPaymentDay: card.agreed_payment_day,
    limitCents: card.limit_cents,
    color: card.color,
    archived: card.payment_methods?.archived_at != null,
    statements: (statements.data ?? [])
      .filter((statement) => statement.card_id === card.id)
      .map((statement) => ({
        id: statement.id,
        period: monthOf(statement.period),
        closingDate: statement.closing_date,
        dueDate: statement.due_date,
        datesEdited: statement.dates_edited,
      })),
  }));
}

/**
 * Se asegura de que existan las filas de resumen para esos meses (con las fechas
 * por defecto de la tarjeta) y devuelve el id de cada uno. Es idempotente.
 */
export async function ensureStatements(
  supabase: Supabase,
  card: CardInfo,
  periods: readonly ISOMonth[],
): Promise<Map<ISOMonth, string>> {
  const ids = new Map(card.statements.map((statement) => [statement.period, statement.id]));
  const missing = [...new Set(periods)].filter((period) => !ids.has(period));
  if (missing.length === 0) return ids;

  const { error } = await supabase.from("card_statements").upsert(
    missing.map((period) => {
      const dates = defaultStatementDates(card, period);
      return {
        card_id: card.id,
        period: toPeriodDate(period),
        closing_date: dates.closingDate,
        due_date: dates.dueDate,
      };
    }),
    { onConflict: "card_id,period", ignoreDuplicates: true },
  );
  if (error) throw new Error(`No se pudieron crear los resúmenes: ${error.message}`);

  const { data, error: readError } = await supabase
    .from("card_statements")
    .select("id, period, closing_date, due_date, dates_edited")
    .eq("card_id", card.id)
    .in("period", missing.map(toPeriodDate));
  if (readError) throw new Error(`No se pudieron leer los resúmenes: ${readError.message}`);

  for (const row of data ?? []) {
    const period = monthOf(row.period);
    ids.set(period, row.id);
    // Mantenemos el objeto en memoria al día para quien siga usando `card`.
    card.statements.push({
      id: row.id,
      period,
      closingDate: row.closing_date,
      dueDate: row.due_date,
      datesEdited: row.dates_edited,
    });
  }
  card.statements.sort((a, b) => a.period.localeCompare(b.period));
  return ids;
}
