import type { Metadata } from "next";
import { Suspense } from "react";
import { Pencil, Plus } from "lucide-react";
import { DeleteButton } from "@/components/cards/statement-forms";
import { BillForm, RentAdjustForm, SkipButton } from "@/components/fixed/bill-forms";
import { PageHeader } from "@/components/layout/page-header";
import { PaymentForm } from "@/components/payment-form";
import { payBill } from "@/lib/actions/fixed";
import { FREQUENCY_MONTHS, type OccurrenceStatus } from "@/lib/domain/bills";
import { addMonthsISO, formatMonth, formatShortDate, monthOf } from "@/lib/domain/dates";
import { formatMoney } from "@/lib/domain/money";
import { getAppData } from "@/lib/queries/app-data";
import { getBills } from "@/lib/queries/fixed";
import type { BillView, OccurrenceView } from "@/lib/server/bills";
import type { Category, PaymentMethod } from "@/lib/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Gastos fijos" };

export default function FijosPage() {
  return (
    <>
      <PageHeader title="Gastos fijos" backHref="/mas" />
      <Suspense fallback={<div className="h-40 animate-pulse rounded-xl bg-muted" aria-busy="true" />}>
        <Content />
      </Suspense>
    </>
  );
}

const STATUS: Record<OccurrenceStatus, { label: string; className: string }> = {
  pending: { label: "Pendiente", className: "bg-muted text-foreground" },
  overdue: { label: "Vencido", className: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300" },
  paid: { label: "Pagado", className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" },
  skipped: { label: "No se paga", className: "bg-muted text-muted-foreground" },
};

async function Content() {
  const [{ today, bills, occurrences }, app] = await Promise.all([getBills(), getAppData()]);
  const categories = app.categories.filter((c) => c.kind === "expense" && !c.archived);
  const methods = app.paymentMethods.filter((m) => !m.archived);
  const current = monthOf(today);
  const year = today.slice(0, 4);
  const byId = new Map(bills.map((bill) => [bill.id, bill]));

  const overdueBefore = occurrences.filter((o) => o.period < current && o.status === "overdue");
  const thisMonth = occurrences.filter((o) => o.period === current);
  const nextMonth = occurrences.filter((o) => o.period === addMonthsISO(current, 1));
  const pendingCents = [...overdueBefore, ...thisMonth]
    .filter((o) => o.status === "pending" || o.status === "overdue")
    .reduce((sum, o) => sum + o.estimatedCents, 0);
  const active = bills.filter((bill) => bill.active);
  const inactive = bills.filter((bill) => !bill.active);
  const rents = active.filter((bill) => bill.rent);

  const renderList = (items: OccurrenceView[]) => (
    <ul className="divide-y overflow-hidden rounded-xl border">
      {items.map((occurrence) => {
        const bill = byId.get(occurrence.billId);
        return bill ? (
          <li key={occurrence.id}>
            <OccurrenceRow
              occurrence={occurrence}
              bill={bill}
              methods={methods}
              defaultMethodId={bill.paymentMethodId ?? app.lastPaymentMethodId}
              year={year}
            />
          </li>
        ) : null;
      })}
    </ul>
  );

  return (
    <div className="flex flex-col gap-6">
      {bills.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          Cargá lo que pagás todos los meses (alquiler, expensas, servicios, suscripciones) y te
          aviso qué falta pagar.
        </p>
      ) : (
        <section className="rounded-xl border p-4">
          <p className="text-sm text-muted-foreground">Te falta pagar este mes</p>
          <p className="text-3xl font-semibold tabular-nums">{formatMoney(pendingCents)}</p>
        </section>
      )}

      {overdueBefore.length > 0 ? (
        <section>
          <h2 className="mb-2 px-1 text-sm font-medium text-red-600 dark:text-red-400">
            Vencidos de meses anteriores
          </h2>
          {renderList(overdueBefore)}
        </section>
      ) : null}

      {thisMonth.length > 0 ? (
        <section>
          <h2 className="mb-2 px-1 text-sm font-medium text-muted-foreground first-letter:uppercase">
            {formatMonth(current)}
          </h2>
          {renderList(thisMonth)}
        </section>
      ) : null}

      {nextMonth.length > 0 ? (
        <section>
          <h2 className="mb-2 px-1 text-sm font-medium text-muted-foreground first-letter:uppercase">
            {formatMonth(addMonthsISO(current, 1))}
          </h2>
          {renderList(nextMonth)}
        </section>
      ) : null}

      {rents.map((bill) => (
        <RentBlock key={bill.id} bill={bill} today={today} />
      ))}

      <BillForm
        categories={categories}
        methods={methods}
        trigger={
          <>
            <Plus aria-hidden />
            Agregar gasto fijo
          </>
        }
        triggerProps={{ variant: "outline", className: "h-12 text-base" }}
      />

      {bills.length > 0 ? (
        <section>
          <h2 className="mb-2 px-1 text-sm font-medium text-muted-foreground">Todos tus gastos fijos</h2>
          <ul className="divide-y overflow-hidden rounded-xl border">
            {[...active, ...inactive].map((bill) => (
              <li key={bill.id} className="flex items-center gap-2 py-1 pl-3 pr-1">
                <BillLine bill={bill} categories={app.categories} />
                <BillForm
                  bill={bill}
                  categories={categories}
                  methods={methods}
                  trigger={<Pencil className="size-4 text-muted-foreground" aria-hidden />}
                  triggerProps={{ variant: "ghost", size: "icon-lg", "aria-label": `Editar ${bill.name}` }}
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function BillLine({ bill, categories }: { bill: BillView; categories: Category[] }) {
  const category = categories.find((c) => c.id === bill.categoryId);
  const every = FREQUENCY_MONTHS[bill.frequency];
  return (
    <span className={cn("min-w-0 flex-1 py-2", !bill.active && "text-muted-foreground")}>
      <span className="flex items-baseline justify-between gap-2">
        <span className="truncate font-medium">{bill.name}</span>
        <span className="shrink-0 tabular-nums">{formatMoney(bill.estimatedCents)}</span>
      </span>
      <span className="block text-sm text-muted-foreground">
        {bill.active ? "" : "Dado de baja · "}
        Día {bill.dueDay}
        {every === 1 ? "" : every === 2 ? " · cada 2 meses" : " · anual"}
        {category ? ` · ${category.name}` : ""}
      </span>
    </span>
  );
}

function OccurrenceRow({
  occurrence,
  bill,
  methods,
  defaultMethodId,
  year,
}: {
  occurrence: OccurrenceView;
  bill: BillView;
  methods: PaymentMethod[];
  defaultMethodId: string | null;
  year: string;
}) {
  const status = STATUS[occurrence.status];
  const open = occurrence.status === "pending" || occurrence.status === "overdue";
  return (
    <div className="flex flex-col gap-2 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-medium">{bill.name}</p>
          <p className="text-sm text-muted-foreground">
            {occurrence.payment
              ? `Pagado el ${formatShortDate(occurrence.payment.date, year)}`
              : `Vence el ${formatShortDate(occurrence.dueDate, year)}`}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className="font-semibold tabular-nums">
            {formatMoney(occurrence.payment?.amountCents ?? occurrence.estimatedCents)}
          </span>
          <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", status.className)}>
            {status.label}
          </span>
        </div>
      </div>
      {open ? (
        <div className="flex items-center justify-between gap-3">
          <SkipButton occurrenceId={occurrence.id} skipped={false} />
          <PaymentForm
            trigger="Pagar"
            triggerProps={{ className: "h-10 px-5" }}
            title={`Pagar ${bill.name}`}
            defaultAmountCents={occurrence.estimatedCents}
            methods={methods}
            defaultMethodId={defaultMethodId}
            hint="Poné lo que pagaste de verdad; el estimado es solo una guía."
            action={payBill.bind(null, occurrence.id)}
          />
        </div>
      ) : null}
      {occurrence.status === "skipped" ? (
        <SkipButton occurrenceId={occurrence.id} skipped />
      ) : null}
      {occurrence.payment ? (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>¿Te equivocaste? Borrá el pago y vuelve a pendiente.</span>
          <DeleteButton kind="transaction" id={occurrence.payment.transactionId} label="Borrar pago" />
        </div>
      ) : null}
    </div>
  );
}

function RentBlock({ bill, today }: { bill: BillView; today: string }) {
  const rent = bill.rent;
  if (!rent) return null;
  const adjustDue = rent.nextAdjustmentDate !== null && rent.nextAdjustmentDate <= today;
  return (
    <section className="flex flex-col gap-3 rounded-xl border p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">Contrato · {bill.name}</h2>
        <span className="font-semibold tabular-nums">{formatMoney(bill.estimatedCents)}</span>
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
        <div>
          <dt className="text-muted-foreground">Inicio</dt>
          <dd className="font-medium">{formatShortDate(rent.startDate)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Vence el contrato</dt>
          <dd className="font-medium">{formatShortDate(rent.endDate)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Ajuste</dt>
          <dd className="font-medium">
            Cada {rent.adjustEveryMonths} meses{rent.indexName ? ` · ${rent.indexName}` : ""}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Próximo ajuste</dt>
          <dd className={cn("font-medium", adjustDue && "text-red-600 dark:text-red-400")}>
            {rent.nextAdjustmentDate ? formatShortDate(rent.nextAdjustmentDate) : "Sin definir"}
          </dd>
        </div>
      </dl>
      {adjustDue ? (
        <p className="text-sm font-medium text-red-600 dark:text-red-400">
          Ya te tocó el ajuste: cargá el monto nuevo cuando lo sepas.
        </p>
      ) : null}
      <RentAdjustForm bill={bill} />
      {rent.adjustments.length > 0 ? (
        <div>
          <h3 className="mb-1 text-sm font-medium text-muted-foreground">Historial de ajustes</h3>
          <ul className="divide-y text-sm">
            {rent.adjustments.map((adjustment) => (
              <li key={adjustment.id} className="flex items-baseline justify-between gap-2 py-2">
                <span>{formatShortDate(adjustment.effectiveDate)}</span>
                <span className="tabular-nums">
                  {formatMoney(adjustment.previousCents)} → {formatMoney(adjustment.newCents)}{" "}
                  <span className="font-medium">(+{adjustment.percent.toLocaleString("es-AR")}%)</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
