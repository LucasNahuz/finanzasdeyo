"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { addMonthsISO, todayInBuenosAires } from "@/lib/domain/dates";
import { planOngoing, planReassignment } from "@/lib/domain/installments";
import { defaultStatementDates, validateEditedDates } from "@/lib/domain/statements";
import { loadLedgers } from "@/lib/queries/cards";
import { saveCardPurchase } from "@/lib/server/card-purchases";
import { ensureStatements, loadCards, type Supabase } from "@/lib/server/cards";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult, CardInfo } from "@/lib/types";
import {
  cardInputSchema,
  chargeInputSchema,
  firstError,
  ongoingInputSchema,
  paymentInputSchema,
  statementDatesSchema,
  type CardInput,
  type ChargeInput,
  type OngoingInput,
  type PaymentInput,
  type StatementDatesInput,
} from "@/lib/validation/schemas";

const idSchema = z.uuid();
const GENERIC_ERROR = "No se pudo guardar. Probá de nuevo.";

async function findCardById(supabase: Supabase, cardId: string): Promise<CardInfo | null> {
  if (!idSchema.safeParse(cardId).success) return null;
  return (await loadCards(supabase)).find((card) => card.id === cardId) ?? null;
}

/**
 * Mueve de resumen las cuotas que quedaron mal asignadas después de un cambio de fechas.
 * No toca resúmenes pagados ni cuotas en curso (que no dependen de la fecha de compra).
 */
async function reassignInstallments(supabase: Supabase, card: CardInfo) {
  const today = todayInBuenosAires();
  const ledger = (await loadLedgers(supabase, today)).find((l) => l.card.id === card.id);
  if (!ledger) return [];
  const locked = new Set(ledger.statements.filter((s) => s.status === "paid").map((s) => s.period));
  const periodById = new Map(ledger.card.statements.map((s) => [s.id, s.period]));

  const { data, error } = await supabase
    .from("installments")
    .select("id, number, statement_id, transactions!inner(id, date, payment_method_id, first_installment_number)")
    .eq("transactions.payment_method_id", card.paymentMethodId)
    .limit(5000);
  if (error) throw new Error(error.message);

  const purchases = new Map<
    string,
    { date: string; installments: Array<{ id: string; number: number; period: string }> }
  >();
  for (const row of data ?? []) {
    if ((row.transactions.first_installment_number ?? 1) > 1) continue;
    const period = periodById.get(row.statement_id);
    if (!period) continue;
    const purchase = purchases.get(row.transactions.id) ?? {
      date: row.transactions.date,
      installments: [],
    };
    purchase.installments.push({ id: row.id, number: row.number, period });
    purchases.set(row.transactions.id, purchase);
  }

  const moves = planReassignment(ledger.card, ledger.card.statements, [...purchases.values()], locked);
  if (moves.length === 0) return [];
  const ids = await ensureStatements(
    supabase,
    ledger.card,
    moves.map((move) => move.toPeriod),
  );
  return moves.map((move) => ({
    installment_id: move.installmentId,
    statement_id: ids.get(move.toPeriod) as string,
  }));
}

export async function saveCard(id: string | null, input: CardInput): Promise<ActionResult<{ id: string }>> {
  const parsed = cardInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const card = parsed.data;
  const holderName = card.holderType === "third_party" ? card.holderName : null;
  const agreedPaymentDay = card.holderType === "third_party" ? card.agreedPaymentDay : null;

  const supabase = await createClient();
  try {
    if (id === null) {
      const { data, error } = await supabase.rpc("create_credit_card", {
        p_name: card.name,
        p_holder_type: card.holderType,
        p_holder_name: holderName as string,
        p_closing_day: card.closingDay,
        p_due_day: card.dueDay,
        p_agreed_payment_day: agreedPaymentDay as number,
        p_limit_cents: card.limitCents as number,
        p_color: card.color,
      });
      if (error || !data) return { ok: false, error: GENERIC_ERROR };
      refresh();
      return { ok: true, id: data };
    }

    const existing = await findCardById(supabase, id);
    if (!existing) return { ok: false, error: "No se encontró la tarjeta." };

    const { error: nameError } = await supabase
      .from("payment_methods")
      .update({ name: card.name })
      .eq("id", existing.paymentMethodId);
    const { error } = await supabase
      .from("credit_cards")
      .update({
        holder_type: card.holderType,
        holder_name: holderName,
        closing_day: card.closingDay,
        due_day: card.dueDay,
        agreed_payment_day: agreedPaymentDay,
        limit_cents: card.limitCents,
        color: card.color,
      })
      .eq("id", id);
    if (error || nameError) return { ok: false, error: GENERIC_ERROR };

    if (existing.closingDay !== card.closingDay || existing.dueDay !== card.dueDay) {
      // Los días nuevos aplican a los resúmenes que todavía no cerraron y que no
      // fueron editados a mano. Lo ya cerrado queda como estaba.
      const today = todayInBuenosAires();
      for (const statement of existing.statements) {
        if (statement.datesEdited || statement.closingDate < today) continue;
        const dates = defaultStatementDates(card, statement.period);
        if (dates.closingDate < today) continue;
        await supabase
          .from("card_statements")
          .update({ closing_date: dates.closingDate, due_date: dates.dueDate })
          .eq("id", statement.id);
      }
      const updated = await findCardById(supabase, id);
      if (updated) {
        const moves = await reassignInstallments(supabase, updated);
        for (const move of moves) {
          await supabase
            .from("installments")
            .update({ statement_id: move.statement_id })
            .eq("id", move.installment_id);
        }
      }
    }

    refresh();
    return { ok: true, id };
  } catch {
    return { ok: false, error: GENERIC_ERROR };
  }
}

/** Cuotas en curso: "próxima cuota a pagar: 4 de 12". Genera solo las que faltan. */
export async function addOngoingInstallments(cardId: string, input: OngoingInput): Promise<ActionResult> {
  const parsed = ongoingInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };

  const supabase = await createClient();
  try {
    const card = await findCardById(supabase, cardId);
    if (!card) return { ok: false, error: "No se encontró la tarjeta." };
    const today = todayInBuenosAires();
    const plan = planOngoing(card, card.statements, today, parsed.data);
    await saveCardPurchase(supabase, card, plan, {
      date: today,
      categoryId: parsed.data.categoryId,
      description: parsed.data.description,
    });
    refresh();
    return { ok: true };
  } catch {
    return { ok: false, error: GENERIC_ERROR };
  }
}

export async function addStatementCharge(statementId: string, input: ChargeInput): Promise<ActionResult> {
  const parsed = chargeInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  if (!idSchema.safeParse(statementId).success) return { ok: false, error: GENERIC_ERROR };

  const supabase = await createClient();
  const { error } = await supabase.from("statement_charges").insert({
    statement_id: statementId,
    kind: parsed.data.kind,
    description: parsed.data.description || null,
    amount_cents: parsed.data.amountCents,
  });
  if (error) return { ok: false, error: GENERIC_ERROR };
  refresh();
  return { ok: true };
}

export async function deleteStatementCharge(chargeId: string): Promise<ActionResult> {
  if (!idSchema.safeParse(chargeId).success) return { ok: false, error: "No se pudo borrar." };
  const supabase = await createClient();
  const { error } = await supabase.from("statement_charges").delete().eq("id", chargeId);
  if (error) return { ok: false, error: "No se pudo borrar." };
  refresh();
  return { ok: true };
}

/**
 * Pago total o parcial de un resumen (o "pagarle a papá"). No es un gasto nuevo:
 * es un movimiento de tipo pago que cancela la obligación del resumen.
 */
export async function payStatement(statementId: string, input: PaymentInput): Promise<ActionResult> {
  const parsed = paymentInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  if (!idSchema.safeParse(statementId).success) return { ok: false, error: GENERIC_ERROR };

  const supabase = await createClient();
  try {
    const today = todayInBuenosAires();
    const ledgers = await loadLedgers(supabase, today);
    const statement = ledgers.flatMap((l) => l.statements).find((s) => s.id === statementId);
    if (!statement) return { ok: false, error: "No se encontró el resumen." };
    if (statement.outstandingCents <= 0) return { ok: false, error: "Ese resumen no tiene saldo pendiente." };
    if (parsed.data.amountCents > statement.outstandingCents) {
      return { ok: false, error: "El pago es mayor a lo que falta pagar de ese resumen." };
    }
    if (parsed.data.date > today) return { ok: false, error: "La fecha del pago no puede ser futura." };

    const { data: method } = await supabase
      .from("payment_methods")
      .select("type")
      .eq("id", parsed.data.paymentMethodId)
      .maybeSingle();
    if (!method || method.type === "credit_card") {
      return { ok: false, error: "Elegí una cuenta, billetera o efectivo para pagar." };
    }

    const { error } = await supabase.from("transactions").insert({
      kind: "card_payment",
      amount_cents: parsed.data.amountCents,
      date: parsed.data.date,
      payment_method_id: parsed.data.paymentMethodId,
      statement_id: statementId,
    });
    if (error) return { ok: false, error: GENERIC_ERROR };
    refresh();
    return { ok: true };
  } catch {
    return { ok: false, error: GENERIC_ERROR };
  }
}

/** Fechas reales de un resumen puntual (los bancos las corren). Reasigna las compras que cambian. */
export async function updateStatementDates(
  cardId: string,
  statementId: string,
  input: StatementDatesInput,
): Promise<ActionResult<{ moved: number }>> {
  const parsed = statementDatesSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };

  const supabase = await createClient();
  try {
    const card = await findCardById(supabase, cardId);
    const current = card?.statements.find((s) => s.id === statementId);
    if (!card || !current) return { ok: false, error: "No se encontró el resumen." };

    // Los vecinos tienen que existir para validar que las fechas no se crucen.
    await ensureStatements(supabase, card, [
      addMonthsISO(current.period, -1),
      addMonthsISO(current.period, 1),
    ]);
    const byPeriod = new Map(card.statements.map((s) => [s.period, s]));
    const edited = { period: current.period, ...parsed.data };
    const invalid = validateEditedDates(
      edited,
      byPeriod.get(addMonthsISO(current.period, -1)),
      byPeriod.get(addMonthsISO(current.period, 1)),
    );
    if (invalid) return { ok: false, error: invalid };

    // Calculamos los movimientos de cuotas como si el resumen ya tuviera las fechas nuevas.
    const simulated: CardInfo = {
      ...card,
      statements: card.statements.map((s) =>
        s.id === statementId ? { ...s, ...parsed.data, datesEdited: true } : s,
      ),
    };
    // reassignInstallments lee de la base, así que primero guardamos las fechas sin movimientos...
    const { error: datesError } = await supabase.rpc("update_statement_dates", {
      p_statement_id: statementId,
      p_closing_date: parsed.data.closingDate,
      p_due_date: parsed.data.dueDate,
      p_moves: [],
    });
    if (datesError) return { ok: false, error: GENERIC_ERROR };

    // ...y después movemos las cuotas en una sola llamada atómica.
    const moves = await reassignInstallments(supabase, simulated);
    if (moves.length > 0) {
      const { error } = await supabase.rpc("update_statement_dates", {
        p_statement_id: statementId,
        p_closing_date: parsed.data.closingDate,
        p_due_date: parsed.data.dueDate,
        p_moves: moves,
      });
      if (error) return { ok: false, error: GENERIC_ERROR };
    }

    refresh();
    return { ok: true, moved: moves.length };
  } catch {
    return { ok: false, error: GENERIC_ERROR };
  }
}
