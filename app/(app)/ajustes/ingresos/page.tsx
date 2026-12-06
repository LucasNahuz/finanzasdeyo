import type { Metadata } from "next";
import { Suspense } from "react";
import { DeleteButton } from "@/components/cards/statement-forms";
import { IncomeForm } from "@/components/debts/debt-forms";
import { PageHeader } from "@/components/layout/page-header";
import { PaymentForm } from "@/components/payment-form";
import { confirmIncome } from "@/lib/actions/fixed";
import { formatShortDate } from "@/lib/domain/dates";
import { formatMoney } from "@/lib/domain/money";
import { getAppData } from "@/lib/queries/app-data";
import { getIncome } from "@/lib/queries/fixed";

export const metadata: Metadata = { title: "Ingresos" };

export default function IngresosPage() {
  return (
    <>
      <PageHeader title="Ingresos" backHref="/mas" />
      <Suspense fallback={<div className="h-40 animate-pulse rounded-xl bg-muted" aria-busy="true" />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const [{ today, sources, thisMonth }, app] = await Promise.all([getIncome(), getAppData()]);
  const methods = app.paymentMethods.filter((m) => !m.archived && m.type !== "credit_card");
  const salary = sources.find((s) => s.kind === "salary");
  const aguinaldo = sources.find((s) => s.kind === "aguinaldo");
  const year = today.slice(0, 4);

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3 rounded-xl border p-4">
        {salary?.amountCents ? (
          <>
            <div>
              <p className="text-sm text-muted-foreground">Sueldo</p>
              <p className="text-3xl font-semibold tabular-nums">{formatMoney(salary.amountCents)}</p>
              <p className="text-sm text-muted-foreground">Cobrás el día {salary.payDay}</p>
            </div>
            <p className="border-t pt-2 text-sm">
              Aguinaldo (junio y diciembre):{" "}
              <span className="font-medium tabular-nums">
                {formatMoney(aguinaldo?.amountCents ?? Math.round(salary.amountCents / 2))}
              </span>
              {aguinaldo?.amountCents ? "" : " · 50% del sueldo"}
            </p>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            Cargá tu sueldo para que pueda decirte cuánto te queda libre cada mes.
          </p>
        )}
        <IncomeForm
          sources={sources}
          trigger={salary ? "Editar" : "Cargar sueldo"}
          triggerProps={{ variant: "outline", className: "h-11" }}
        />
      </section>

      {thisMonth.length > 0 ? (
        <section>
          <h2 className="mb-2 px-1 text-sm font-medium text-muted-foreground">Este mes</h2>
          <ul className="divide-y overflow-hidden rounded-xl border">
            {thisMonth.map((income) => (
              <li key={income.sourceId} className="flex flex-col gap-2 p-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-medium">{income.name}</span>
                  <span className="font-semibold tabular-nums">
                    {formatMoney(income.received?.amountCents ?? income.amountCents)}
                  </span>
                </div>
                {income.received ? (
                  <div className="flex items-center justify-between text-sm text-emerald-600 dark:text-emerald-400">
                    <span>Cobrado el {formatShortDate(income.received.date, year)}</span>
                    <DeleteButton
                      kind="transaction"
                      id={income.received.transactionId}
                      label="Borrar cobro"
                    />
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm text-muted-foreground">
                      {income.date <= today ? "¿Ya cobraste?" : `Lo esperás el ${formatShortDate(income.date, year)}`}
                    </span>
                    <PaymentForm
                      trigger="Confirmar cobro"
                      triggerProps={{ className: "h-10" }}
                      title={`Cobro de ${income.name.toLowerCase()}`}
                      submitLabel="Confirmar"
                      successMessage="Cobro registrado"
                      amountLabel="Cuánto cobraste"
                      methodLabel="Dónde entró"
                      defaultAmountCents={income.amountCents}
                      methods={methods}
                      defaultMethodId={null}
                      action={confirmIncome.bind(null, income.sourceId)}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <p className="px-1 text-sm text-muted-foreground">
        Los ingresos extra (un trabajo aparte, una venta) cargalos desde el botón + como ingreso.
      </p>
    </div>
  );
}
