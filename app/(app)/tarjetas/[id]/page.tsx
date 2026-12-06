import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, Pencil } from "lucide-react";
import { CardForm } from "@/components/cards/card-form";
import { StatusBadge, statementTitle } from "@/components/cards/labels";
import { DeleteButton, OngoingForm, PayStatementForm } from "@/components/cards/statement-forms";
import { CategoryIcon } from "@/components/category-icon";
import { PageHeader } from "@/components/layout/page-header";
import { formatMonth, formatShortDate } from "@/lib/domain/dates";
import { formatMoney } from "@/lib/domain/money";
import type { StatementState } from "@/lib/domain/statement-balance";
import { getAppData } from "@/lib/queries/app-data";
import { getLedgers, getPendingPlans } from "@/lib/queries/cards";

export const metadata: Metadata = { title: "Tarjeta" };

export default function TarjetaPage({ params }: PageProps<"/tarjetas/[id]">) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Tarjeta" backHref="/tarjetas" />
          <div className="h-64 animate-pulse rounded-xl bg-muted" aria-busy="true" />
        </>
      }
    >
      <CardDetail params={params} />
    </Suspense>
  );
}

async function CardDetail({ params }: Pick<PageProps<"/tarjetas/[id]">, "params">) {
  const { id } = await params;
  const [{ today, ledgers }, appData] = await Promise.all([getLedgers(), getAppData()]);
  const ledger = ledgers.find((l) => l.card.id === id);
  if (!ledger) notFound();

  const { card, statements, due, open, debt } = ledger;
  const plans = await getPendingPlans(ledger);
  const year = today.slice(0, 4);
  const isThirdParty = card.holderType === "third_party";
  const accounts = appData.paymentMethods.filter((m) => !m.archived && m.type !== "credit_card");
  const categories = new Map(appData.categories.map((c) => [c.id, c]));
  const expenseCategories = appData.categories.filter((c) => c.kind === "expense" && !c.archived);

  const upcoming = statements.filter(
    (s) => open && s.period > open.period && s.totalCents > 0,
  );
  const history = statements
    .filter((s) => s.status !== "open" && s.id !== due?.id && s.totalCents > 0)
    .reverse();

  return (
    <>
      <PageHeader
        title={card.name}
        subtitle={`${isThirdParty ? `De ${card.holderName} · ` : ""}Cierra el ${card.closingDay} · vence el ${card.dueDay}${card.agreedPaymentDay ? ` · le pagás el ${card.agreedPaymentDay}` : ""}`}
        backHref="/tarjetas"
      />
      <div className="flex flex-col gap-6">
        <CardForm
          card={card}
          trigger={
            <>
              <Pencil aria-hidden />
              Editar tarjeta
            </>
          }
          triggerProps={{ variant: "outline", className: "-mt-2 h-10 self-start" }}
        />

        {isThirdParty ? (
          <section className="rounded-xl border p-4">
            <h2 className="text-sm text-muted-foreground">Le debés a {card.holderName}</h2>
            <p className="text-3xl font-semibold tabular-nums">{formatMoney(debt.totalCents)}</p>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-muted-foreground">Este mes</dt>
                <dd className="font-medium tabular-nums">{formatMoney(debt.thisMonthCents)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Terminás de pagarle</dt>
                <dd className="font-medium first-letter:uppercase">
                  {debt.endsMonth ? `en ${formatMonth(debt.endsMonth)}` : "No le debés nada"}
                </dd>
              </div>
            </dl>
          </section>
        ) : card.limitCents ? (
          <section className="rounded-xl border p-4">
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-muted-foreground">Límite usado</span>
              <span className="font-medium tabular-nums">
                {formatMoney(debt.totalCents)} de {formatMoney(card.limitCents)}
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${Math.min(100, (debt.totalCents / card.limitCents) * 100)}%` }}
              />
            </div>
          </section>
        ) : null}

        {due ? (
          <section className="rounded-xl border p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-medium first-letter:uppercase">{statementTitle(due)}</h2>
              <StatusBadge status={due.status} />
            </div>
            <p className="mt-1 text-3xl font-semibold tabular-nums">
              {formatMoney(due.outstandingCents)}
            </p>
            <p className="text-sm text-muted-foreground">
              {isThirdParty ? "Le pagás el " : "Vence el "}
              {formatShortDate(due.payDate, year)}
              {due.paidCents > 0 ? ` · ya pagaste ${formatMoney(due.paidCents)}` : ""}
            </p>
            {due.previousBalanceCents > 0 ? (
              <p className="mt-1 text-sm font-medium text-red-600 dark:text-red-400">
                Incluye {formatMoney(due.previousBalanceCents)} de saldo anterior
              </p>
            ) : null}
            <div className="mt-3 flex gap-2">
              <PayStatementForm
                statementId={due.id}
                outstandingCents={due.outstandingCents}
                accounts={accounts}
                defaultAccountId={appData.lastPaymentMethodId}
                payeeName={isThirdParty ? card.holderName : null}
                triggerProps={{ className: "h-11 flex-1 text-base" }}
              />
              <Link
                href={`/tarjetas/${card.id}/resumen/${due.id}`}
                className="flex h-11 items-center rounded-lg border px-4 text-sm font-medium active:bg-muted"
              >
                Ver detalle
              </Link>
            </div>
          </section>
        ) : null}

        {open ? (
          <section>
            <h2 className="mb-2 px-1 text-sm font-medium text-muted-foreground">Resumen abierto</h2>
            <StatementLink cardId={card.id} statement={open} year={year} detail={`Cierra el ${formatShortDate(open.closingDate, year)} · vence el ${formatShortDate(open.dueDate, year)}`} />
          </section>
        ) : null}

        {upcoming.length > 0 ? (
          <section>
            <h2 className="mb-2 px-1 text-sm font-medium text-muted-foreground">
              Resúmenes siguientes
            </h2>
            <ul className="divide-y overflow-hidden rounded-xl border">
              {upcoming.map((statement) => (
                <li key={statement.id}>
                  <StatementLink cardId={card.id} statement={statement} year={year} flat detail={`Vence el ${formatShortDate(statement.dueDate, year)}`} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section>
          <h2 className="mb-2 px-1 text-sm font-medium text-muted-foreground">Cuotas pendientes</h2>
          {plans.length > 0 ? (
            <ul className="mb-3 divide-y overflow-hidden rounded-xl border">
              {plans.map((plan) => {
                const category = plan.categoryId ? categories.get(plan.categoryId) : undefined;
                return (
                  <li key={plan.transactionId} className="flex items-center gap-3 px-3 py-2.5">
                    {category ? <CategoryIcon icon={category.icon} color={category.color} /> : null}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">
                        {plan.description ?? category?.name ?? "Compra"}
                      </span>
                      <span className="block text-sm text-muted-foreground">
                        Faltan {plan.remaining} de {plan.count} · {formatMoney(plan.installmentCents)} c/u
                      </span>
                    </span>
                    <span className="shrink-0 font-medium tabular-nums">
                      {formatMoney(plan.remainingCents)}
                    </span>
                    <DeleteButton
                      kind="transaction"
                      id={plan.transactionId}
                      label="Borrar compra y sus cuotas"
                      confirmLabel="¿Borrar todas las cuotas?"
                    />
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mb-3 px-1 text-sm text-muted-foreground">No tenés compras en cuotas pendientes.</p>
          )}
          <OngoingForm cardId={card.id} categories={expenseCategories} />
        </section>

        {history.length > 0 ? (
          <section>
            <h2 className="mb-2 px-1 text-sm font-medium text-muted-foreground">Historial</h2>
            <ul className="divide-y overflow-hidden rounded-xl border">
              {history.map((statement) => (
                <li key={statement.id}>
                  <StatementLink cardId={card.id} statement={statement} year={year} flat badge />
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </>
  );
}

function StatementLink({
  cardId,
  statement,
  year,
  detail,
  flat,
  badge,
}: {
  cardId: string;
  statement: StatementState;
  year: string;
  detail?: string;
  flat?: boolean;
  badge?: boolean;
}) {
  return (
    <Link
      href={`/tarjetas/${cardId}/resumen/${statement.id}`}
      className={`flex items-center gap-3 px-3 py-3 active:bg-muted ${flat ? "" : "rounded-xl border"}`}
    >
      <span className="min-w-0 flex-1">
        <span className="block font-medium first-letter:uppercase">{formatMonth(statement.period)}</span>
        <span className="block text-sm text-muted-foreground">
          {detail ?? `Venció el ${formatShortDate(statement.dueDate, year)}`}
        </span>
        {statement.previousBalanceCents > 0 ? (
          <span className="block text-sm font-medium text-red-600 dark:text-red-400">
            Incluye {formatMoney(statement.previousBalanceCents)} de saldo anterior
          </span>
        ) : null}
      </span>
      {badge ? <StatusBadge status={statement.status} /> : null}
      <span className="shrink-0 font-medium tabular-nums">{formatMoney(statement.totalCents)}</span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}
