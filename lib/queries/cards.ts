import "server-only";
import { addMonthsISO, monthOf, todayInBuenosAires, type ISODate } from "@/lib/domain/dates";
import {
  cardDebtSummary,
  computeStatements,
  type CardDebtSummary,
  type StatementState,
} from "@/lib/domain/statement-balance";
import { statementPayDate } from "@/lib/domain/statements";
import { ensureStatements, loadCards, type Supabase } from "@/lib/server/cards";
import { createClient } from "@/lib/supabase/server";
import type { CardInfo } from "@/lib/types";

export type CardLedger = {
  card: CardInfo;
  /** Todos los resúmenes, del más viejo al más nuevo, con su estado calculado. */
  statements: StatementState[];
  debt: CardDebtSummary;
  /** El resumen cerrado que hay que pagar ahora (el más viejo con saldo), si hay. */
  due: StatementState | null;
  /** El resumen que está acumulando compras. */
  open: StatementState | null;
};

/** Estado completo de las tarjetas: resúmenes, saldos y deuda. */
export async function loadLedgers(supabase: Supabase, today: ISODate): Promise<CardLedger[]> {
  const cards = await loadCards(supabase);

  // Siempre tiene que existir el resumen abierto y el siguiente (para el saldo anterior).
  const current = monthOf(today);
  await Promise.all(
    cards
      .filter((card) => !card.archived)
      .map((card) =>
        ensureStatements(supabase, card, [-1, 0, 1, 2].map((delta) => addMonthsISO(current, delta))),
      ),
  );

  const { data: totals, error } = await supabase
    .from("statement_totals")
    .select("statement_id, installments_cents, charges_cents, paid_cents");
  if (error) throw new Error(`No se pudieron cargar los totales: ${error.message}`);
  const totalsById = new Map((totals ?? []).map((row) => [row.statement_id, row]));

  return cards.map((card) => {
    const statements = computeStatements(
      card.statements.map((statement) => {
        const sums = totalsById.get(statement.id);
        return {
          id: statement.id,
          period: statement.period,
          closingDate: statement.closingDate,
          dueDate: statement.dueDate,
          payDate: statementPayDate(card, statement),
          installmentsCents: sums?.installments_cents ?? 0,
          chargesCents: sums?.charges_cents ?? 0,
          paidCents: sums?.paid_cents ?? 0,
        };
      }),
      today,
    );
    return {
      card,
      statements,
      debt: cardDebtSummary(statements, today),
      due:
        statements.find(
          (s) => (s.status === "closed" || s.status === "partial") && s.outstandingCents > 0,
        ) ?? null,
      open: statements.find((s) => s.status === "open") ?? null,
    };
  });
}

export async function getLedgers(): Promise<{ today: ISODate; ledgers: CardLedger[] }> {
  const supabase = await createClient();
  const today = todayInBuenosAires();
  return { today, ledgers: await loadLedgers(supabase, today) };
}

export type StatementItem = {
  installmentId: string;
  transactionId: string;
  number: number;
  count: number;
  amountCents: number;
  description: string | null;
  categoryId: string | null;
  date: ISODate;
};

export type StatementDetail = {
  items: StatementItem[];
  charges: Array<{ id: string; kind: string; description: string | null; amountCents: number }>;
  payments: Array<{ id: string; date: ISODate; amountCents: number; paymentMethodId: string | null }>;
};

export async function getStatementDetail(statementId: string): Promise<StatementDetail> {
  const supabase = await createClient();
  const [items, charges, payments] = await Promise.all([
    supabase
      .from("installments")
      .select(
        "id, number, amount_cents, transactions!inner(id, description, category_id, date, installments_count)",
      )
      .eq("statement_id", statementId)
      .limit(1000),
    supabase
      .from("statement_charges")
      .select("id, kind, description, amount_cents")
      .eq("statement_id", statementId)
      .order("created_at"),
    supabase
      .from("transactions")
      .select("id, date, amount_cents, payment_method_id")
      .eq("statement_id", statementId)
      .eq("kind", "card_payment")
      .order("date"),
  ]);
  const failed = items.error ?? charges.error ?? payments.error;
  if (failed) throw new Error(`No se pudo cargar el resumen: ${failed.message}`);

  return {
    items: (items.data ?? [])
      .map((row) => ({
        installmentId: row.id,
        transactionId: row.transactions.id,
        number: row.number,
        count: row.transactions.installments_count ?? 1,
        amountCents: row.amount_cents,
        description: row.transactions.description,
        categoryId: row.transactions.category_id,
        date: row.transactions.date,
      }))
      .sort((a, b) => b.date.localeCompare(a.date)),
    charges: (charges.data ?? []).map((row) => ({
      id: row.id,
      kind: row.kind,
      description: row.description,
      amountCents: row.amount_cents,
    })),
    payments: (payments.data ?? []).map((row) => ({
      id: row.id,
      date: row.date,
      amountCents: row.amount_cents,
      paymentMethodId: row.payment_method_id,
    })),
  };
}

export type PendingPlan = {
  transactionId: string;
  description: string | null;
  categoryId: string | null;
  installmentCents: number;
  count: number;
  /** Cuotas que todavía no cayeron en un resumen pagado. */
  remaining: number;
  remainingCents: number;
  nextNumber: number;
};

/** Compras en cuotas con cuotas pendientes (en resúmenes que no están pagados). */
export async function getPendingPlans(ledger: CardLedger): Promise<PendingPlan[]> {
  const unpaid = ledger.statements.filter((s) => s.status !== "paid").map((s) => s.id);
  if (unpaid.length === 0) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("installments")
    .select(
      "number, amount_cents, transactions!inner(id, description, category_id, installments_count)",
    )
    .in("statement_id", unpaid)
    .gt("transactions.installments_count", 1)
    .limit(1000);
  if (error) throw new Error(`No se pudieron cargar las cuotas: ${error.message}`);

  const plans = new Map<string, PendingPlan>();
  for (const row of data ?? []) {
    const tx = row.transactions;
    const plan = plans.get(tx.id) ?? {
      transactionId: tx.id,
      description: tx.description,
      categoryId: tx.category_id,
      installmentCents: row.amount_cents,
      count: tx.installments_count ?? 1,
      remaining: 0,
      remainingCents: 0,
      nextNumber: row.number,
    };
    plan.remaining += 1;
    plan.remainingCents += row.amount_cents;
    plan.nextNumber = Math.min(plan.nextNumber, row.number);
    plans.set(tx.id, plan);
  }
  return [...plans.values()].sort((a, b) => b.remainingCents - a.remainingCents);
}
