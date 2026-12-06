import "server-only";
import type { PlannedInstallment } from "@/lib/domain/installments";
import { ensureStatements, type Supabase } from "@/lib/server/cards";
import type { CardInfo } from "@/lib/types";

type PurchaseFields = {
  replaceId?: string | null;
  date: string;
  categoryId: string | null;
  description: string | null;
  billOccurrenceId?: string | null;
};

/**
 * Guarda una compra con tarjeta y sus cuotas en una sola transacción de base.
 * `plan` viene de lib/domain (planPurchase o planOngoing).
 */
export async function saveCardPurchase(
  supabase: Supabase,
  card: CardInfo,
  plan: readonly PlannedInstallment[],
  fields: PurchaseFields,
): Promise<string> {
  const first = plan[0];
  if (!first) throw new Error("La compra no tiene cuotas");

  const statementIds = await ensureStatements(
    supabase,
    card,
    plan.map((installment) => installment.period),
  );

  const { data, error } = await supabase.rpc("save_card_purchase", {
    // Los tipos generados no marcan los parámetros opcionales como nullable.
    p_replace_id: (fields.replaceId ?? null) as unknown as string,
    p_amount_cents: plan.reduce((sum, installment) => sum + installment.amountCents, 0),
    p_date: fields.date,
    p_category_id: fields.categoryId as string,
    p_payment_method_id: card.paymentMethodId,
    p_description: fields.description as string,
    p_first_installment_number: first.number,
    p_bill_occurrence_id: (fields.billOccurrenceId ?? null) as unknown as string,
    p_installments: plan.map((installment) => ({
      number: installment.number,
      amount_cents: installment.amountCents,
      statement_id: statementIds.get(installment.period) ?? null,
      consumption_month: `${installment.consumptionMonth}-01`,
    })),
  });
  if (error || !data) throw new Error(error?.message ?? "No se pudo guardar la compra");
  return data;
}
