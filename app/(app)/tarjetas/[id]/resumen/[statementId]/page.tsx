import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { StatusBadge, statementTitle } from "@/components/cards/labels";
import {
  AddChargeForm,
  CHARGE_KINDS,
  DeleteButton,
  EditDatesForm,
  PayStatementForm,
} from "@/components/cards/statement-forms";
import { CategoryIcon } from "@/components/category-icon";
import { PageHeader } from "@/components/layout/page-header";
import { formatShortDate } from "@/lib/domain/dates";
import { formatMoney } from "@/lib/domain/money";
import { getAppData } from "@/lib/queries/app-data";
import { getLedgers, getStatementDetail } from "@/lib/queries/cards";

export const metadata: Metadata = { title: "Resumen" };

type Props = PageProps<"/tarjetas/[id]/resumen/[statementId]">;

export default function ResumenPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Resumen" />
          <div className="h-64 animate-pulse rounded-xl bg-muted" aria-busy="true" />
        </>
      }
    >
      <Statement params={params} />
    </Suspense>
  );
}

async function Statement({ params }: Pick<Props, "params">) {
  const { id, statementId } = await params;
  const [{ today, ledgers }, appData] = await Promise.all([getLedgers(), getAppData()]);
  const ledger = ledgers.find((l) => l.card.id === id);
  const statement = ledger?.statements.find((s) => s.id === statementId);
  if (!ledger || !statement) notFound();

  const detail = await getStatementDetail(statement.id);
  const { card } = ledger;
  const year = today.slice(0, 4);
  const isThirdParty = card.holderType === "third_party";
  const categories = new Map(appData.categories.map((c) => [c.id, c]));
  const methods = new Map(appData.paymentMethods.map((m) => [m.id, m.name]));
  const accounts = appData.paymentMethods.filter((m) => !m.archived && m.type !== "credit_card");
  const canPay = statement.status !== "open" && statement.outstandingCents > 0;

  return (
    <>
      <PageHeader
        title={statementTitle(statement).replace(/^r/, "R")}
        subtitle={card.name}
        backHref={`/tarjetas/${card.id}`}
      />
      <div className="flex flex-col gap-6">
        <section className="rounded-xl border p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm text-muted-foreground">
              {statement.status === "open" ? "Va acumulando" : "Total del resumen"}
            </span>
            <StatusBadge status={statement.status} />
          </div>
          <p className="text-3xl font-semibold tabular-nums">{formatMoney(statement.totalCents)}</p>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-muted-foreground">Cierre</dt>
              <dd className="font-medium">{formatShortDate(statement.closingDate, year)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Vencimiento</dt>
              <dd className="font-medium">{formatShortDate(statement.dueDate, year)}</dd>
            </div>
            {isThirdParty && statement.payDate !== statement.dueDate ? (
              <div>
                <dt className="text-muted-foreground">Le pagás a {card.holderName}</dt>
                <dd className="font-medium">{formatShortDate(statement.payDate, year)}</dd>
              </div>
            ) : null}
            {statement.paidCents > 0 ? (
              <div>
                <dt className="text-muted-foreground">Falta pagar</dt>
                <dd className="font-medium tabular-nums">{formatMoney(statement.remainingCents)}</dd>
              </div>
            ) : null}
          </dl>
          {statement.carriedCents > 0 ? (
            <p className="mt-3 text-sm font-medium text-red-600 dark:text-red-400">
              Ya venció: lo que faltaba ({formatMoney(statement.carriedCents)}) pasó al resumen
              siguiente como saldo anterior.
            </p>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2">
            {canPay ? (
              <PayStatementForm
                statementId={statement.id}
                outstandingCents={statement.outstandingCents}
                accounts={accounts}
                defaultAccountId={appData.lastPaymentMethodId}
                payeeName={isThirdParty ? card.holderName : null}
                triggerProps={{ className: "h-10 flex-1" }}
              />
            ) : null}
            {statement.status !== "paid" ? (
              <EditDatesForm
                cardId={card.id}
                statementId={statement.id}
                closingDate={statement.closingDate}
                dueDate={statement.dueDate}
              />
            ) : null}
          </div>
        </section>

        {statement.previousBalanceCents > 0 ? (
          <section className="flex items-center justify-between rounded-xl border border-red-300 bg-red-50 p-3 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
            <span className="font-medium">Saldo anterior</span>
            <span className="font-semibold tabular-nums">
              {formatMoney(statement.previousBalanceCents)}
            </span>
          </section>
        ) : null}

        <section>
          <h2 className="mb-2 flex items-baseline justify-between px-1 text-sm font-medium text-muted-foreground">
            <span>{isThirdParty ? "Mis compras" : "Consumos"}</span>
            <span className="tabular-nums">{formatMoney(statement.installmentsCents)}</span>
          </h2>
          {detail.items.length === 0 ? (
            <p className="px-1 text-sm text-muted-foreground">Sin compras en este resumen.</p>
          ) : (
            <ul className="divide-y overflow-hidden rounded-xl border">
              {detail.items.map((item) => {
                const category = item.categoryId ? categories.get(item.categoryId) : undefined;
                return (
                  <li key={item.installmentId} className="flex items-center gap-3 px-3 py-2.5">
                    {category ? <CategoryIcon icon={category.icon} color={category.color} /> : null}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">
                        {item.description ?? category?.name ?? "Compra"}
                      </span>
                      <span className="block text-sm text-muted-foreground">
                        {item.count > 1 ? `Cuota ${item.number} de ${item.count}` : formatShortDate(item.date, year)}
                      </span>
                    </span>
                    <span className="shrink-0 font-medium tabular-nums">
                      {formatMoney(item.amountCents)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section>
          <h2 className="mb-2 flex items-baseline justify-between px-1 text-sm font-medium text-muted-foreground">
            <span>Otros cargos</span>
            <span className="tabular-nums">{formatMoney(statement.chargesCents)}</span>
          </h2>
          {detail.charges.length > 0 ? (
            <ul className="mb-3 divide-y overflow-hidden rounded-xl border">
              {detail.charges.map((charge) => (
                <li key={charge.id} className="flex items-center gap-3 py-1 pr-1 pl-3">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{CHARGE_KINDS[charge.kind] ?? "Cargo"}</span>
                    {charge.description ? (
                      <span className="block truncate text-sm text-muted-foreground">
                        {charge.description}
                      </span>
                    ) : null}
                  </span>
                  <span className="shrink-0 font-medium tabular-nums">
                    {formatMoney(charge.amountCents)}
                  </span>
                  <DeleteButton kind="charge" id={charge.id} label="Borrar cargo" />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mb-3 px-1 text-sm text-muted-foreground">
              Cuando te llegue el resumen real, agregá acá intereses, impuestos, sellos o
              comisiones.
            </p>
          )}
          {statement.status !== "paid" ? <AddChargeForm statementId={statement.id} /> : null}
        </section>

        {detail.payments.length > 0 ? (
          <section>
            <h2 className="mb-2 flex items-baseline justify-between px-1 text-sm font-medium text-muted-foreground">
              <span>Pagos</span>
              <span className="tabular-nums">{formatMoney(statement.paidCents)}</span>
            </h2>
            <ul className="divide-y overflow-hidden rounded-xl border">
              {detail.payments.map((payment) => (
                <li key={payment.id} className="flex items-center gap-3 py-1 pr-1 pl-3">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{formatShortDate(payment.date, year)}</span>
                    <span className="block truncate text-sm text-muted-foreground">
                      Desde {(payment.paymentMethodId && methods.get(payment.paymentMethodId)) || "—"}
                    </span>
                  </span>
                  <span className="shrink-0 font-medium tabular-nums">
                    {formatMoney(payment.amountCents)}
                  </span>
                  <DeleteButton kind="transaction" id={payment.id} label="Borrar pago" />
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </>
  );
}
