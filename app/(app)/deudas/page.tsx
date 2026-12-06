import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { ChevronRight, Pencil, Plus } from "lucide-react";
import { DeleteButton } from "@/components/cards/statement-forms";
import { CloseDebtButton, DebtForm } from "@/components/debts/debt-forms";
import { PageHeader } from "@/components/layout/page-header";
import { PaymentForm } from "@/components/payment-form";
import { payDebt } from "@/lib/actions/fixed";
import { formatMonth, formatShortDate, todayInBuenosAires } from "@/lib/domain/dates";
import { formatMoney } from "@/lib/domain/money";
import { getAppData } from "@/lib/queries/app-data";
import { getLedgers, type CardLedger } from "@/lib/queries/cards";
import { getDebts } from "@/lib/queries/fixed";
import type { DebtView } from "@/lib/server/debts";
import type { PaymentMethod } from "@/lib/types";

export const metadata: Metadata = { title: "Deudas" };

export default function DeudasPage() {
  return (
    <>
      <PageHeader title="Deudas" backHref="/mas" />
      <Suspense fallback={<div className="h-40 animate-pulse rounded-xl bg-muted" aria-busy="true" />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const [debts, { ledgers }, app] = await Promise.all([getDebts(), getLedgers(), getAppData()]);
  const today = todayInBuenosAires();
  const year = today.slice(0, 4);
  const methods = app.paymentMethods.filter((m) => !m.archived && m.type !== "credit_card");
  const thirdParty = ledgers.filter(
    (ledger) => ledger.card.holderType === "third_party" && !ledger.card.archived,
  );
  const open = debts.filter((debt) => !debt.closed);
  const closed = debts.filter((debt) => debt.closed);
  const totalCents =
    open.reduce((sum, debt) => sum + debt.summary.remainingCents, 0) +
    thirdParty.reduce((sum, ledger) => sum + ledger.debt.totalCents, 0);

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-xl border p-4">
        <p className="text-sm text-muted-foreground">Debés en total</p>
        <p className="text-3xl font-semibold tabular-nums">{formatMoney(totalCents)}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Sin contar los resúmenes de tus propias tarjetas.
        </p>
      </section>

      {thirdParty.map((ledger) => (
        <ThirdPartyCard key={ledger.card.id} ledger={ledger} year={year} />
      ))}

      {open.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {open.map((debt) => (
            <li key={debt.id}>
              <DebtCard
                debt={debt}
                methods={methods}
                defaultMethodId={app.lastPaymentMethodId}
                year={year}
              />
            </li>
          ))}
        </ul>
      ) : thirdParty.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          No tenés deudas cargadas. Acá van los préstamos en cuotas y la plata que le debés a
          alguien.
        </p>
      ) : null}

      <DebtForm
        trigger={
          <>
            <Plus aria-hidden />
            Agregar deuda o préstamo
          </>
        }
        triggerProps={{ variant: "outline", className: "h-12 text-base" }}
      />

      {closed.length > 0 ? (
        <section>
          <h2 className="mb-2 px-1 text-sm font-medium text-muted-foreground">Archivadas</h2>
          <ul className="divide-y overflow-hidden rounded-xl border">
            {closed.map((debt) => (
              <li key={debt.id} className="flex items-center justify-between gap-2 p-3 text-muted-foreground">
                <span className="truncate">{debt.counterparty}</span>
                <CloseDebtButton debtId={debt.id} closed />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function ThirdPartyCard({ ledger, year }: { ledger: CardLedger; year: string }) {
  const { card, debt, due } = ledger;
  return (
    <Link
      href={`/tarjetas/${card.id}`}
      className="flex flex-col gap-2 rounded-xl border-2 border-primary/40 p-4 active:bg-muted"
    >
      <span className="flex items-center justify-between gap-2">
        <span className="font-semibold">Le debés a {card.holderName ?? "un tercero"}</span>
        <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
      </span>
      <span className="text-3xl font-semibold tabular-nums">{formatMoney(debt.totalCents)}</span>
      <span className="text-sm text-muted-foreground">
        {card.name} · incluye las cuotas que todavía no cerraron
      </span>
      <span className="grid grid-cols-2 gap-3 border-t pt-2 text-sm">
        <span>
          <span className="block text-muted-foreground">Le pagás este mes</span>
          <span className="font-medium tabular-nums">{formatMoney(debt.thisMonthCents)}</span>
          {due ? (
            <span className="block text-muted-foreground">el {formatShortDate(due.payDate, year)}</span>
          ) : null}
        </span>
        <span>
          <span className="block text-muted-foreground">Terminás de pagar</span>
          <span className="font-medium first-letter:uppercase">
            {debt.endsMonth ? formatMonth(debt.endsMonth) : "No debés nada"}
          </span>
        </span>
      </span>
    </Link>
  );
}

function DebtCard({
  debt,
  methods,
  defaultMethodId,
  year,
}: {
  debt: DebtView;
  methods: PaymentMethod[];
  defaultMethodId: string | null;
  year: string;
}) {
  const { summary } = debt;
  const percent = Math.round(summary.progress * 100);
  const settled = summary.remainingCents <= 0;
  return (
    <article className="flex flex-col gap-3 rounded-xl border p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate font-semibold">{debt.counterparty}</h2>
          <p className="text-sm text-muted-foreground">
            {debt.kind === "loan" ? "Préstamo" : "Deuda personal"}
            {summary.installmentsCount !== null
              ? ` · ${summary.installmentsPaid} de ${summary.installmentsCount} cuotas pagas`
              : ""}
          </p>
        </div>
        <DebtForm
          debt={debt}
          trigger={<Pencil className="size-4 text-muted-foreground" aria-hidden />}
          triggerProps={{ variant: "ghost", size: "icon-lg", "aria-label": `Editar ${debt.counterparty}` }}
        />
      </div>

      <div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-2xl font-semibold tabular-nums">
            {formatMoney(summary.remainingCents)}
          </span>
          <span className="text-sm text-muted-foreground">de {formatMoney(summary.totalCents)}</span>
        </div>
        <div
          role="progressbar"
          aria-label="Pagado"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="mt-2 h-2 overflow-hidden rounded-full bg-muted"
        >
          <div className="h-full rounded-full bg-emerald-500" style={{ width: `${percent}%` }} />
        </div>
        <p className="mt-1 text-sm text-muted-foreground">Pagaste el {percent}%</p>
      </div>

      {summary.next ? (
        <p className="text-sm">
          Próxima cuota: <span className="font-medium">{summary.next.number}</span> de{" "}
          {summary.installmentsCount}, vence el {formatShortDate(summary.next.dueDate, year)}
          {summary.endsMonth ? ` · terminás en ${formatMonth(summary.endsMonth)}` : ""}
        </p>
      ) : null}
      {debt.notes ? <p className="text-sm text-muted-foreground">{debt.notes}</p> : null}

      <div className="flex items-center justify-between gap-3">
        <CloseDebtButton debtId={debt.id} closed={false} />
        {settled ? (
          <span className="text-sm font-medium text-emerald-600 dark:text-emerald-400">Saldada</span>
        ) : (
          <PaymentForm
            trigger={summary.next ? "Pagar cuota" : "Registrar pago"}
            triggerProps={{ className: "h-10 px-5" }}
            title={`Pago a ${debt.counterparty}`}
            amountLabel="Monto"
            methodLabel="De dónde sale la plata"
            defaultAmountCents={summary.next?.amountCents ?? summary.remainingCents}
            methods={methods}
            defaultMethodId={defaultMethodId}
            hint="No cuenta como gasto nuevo: es plata que sale para cancelar deuda."
            action={payDebt.bind(null, debt.id)}
          />
        )}
      </div>

      {debt.payments.length > 0 ? (
        <details className="text-sm">
          <summary className="cursor-pointer py-1 font-medium text-muted-foreground">
            Pagos registrados ({debt.payments.length})
          </summary>
          <ul className="divide-y">
            {debt.payments.map((payment) => (
              <li key={payment.id} className="flex items-center justify-between gap-2 py-1">
                <span>{formatShortDate(payment.date, year)}</span>
                <span className="flex items-center gap-1 tabular-nums">
                  {formatMoney(payment.amountCents)}
                  <DeleteButton kind="transaction" id={payment.id} label="Borrar pago" />
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </article>
  );
}
