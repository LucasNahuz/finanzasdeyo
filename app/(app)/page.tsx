import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarDays, ChevronRight } from "lucide-react";
import { BudgetBar } from "@/components/budgets/budget-bar";
import { PayStatementForm } from "@/components/cards/statement-forms";
import { PageHeader } from "@/components/layout/page-header";
import { PaymentForm } from "@/components/payment-form";
import { payBill, payDebt } from "@/lib/actions/fixed";
import {
  addDaysISO,
  addMonthsISO,
  formatLongDate,
  formatMonth,
  formatShortDate,
  monthOf,
  todayInBuenosAires,
} from "@/lib/domain/dates";
import { formatMoney } from "@/lib/domain/money";
import { availableThisMonth, buildMonthPlan, type Commitment } from "@/lib/domain/planning";
import { getAppData } from "@/lib/queries/app-data";
import { getPlanning } from "@/lib/queries/planning";
import { requireUser } from "@/lib/supabase/auth";
import type { PaymentMethod } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function HomePage() {
  return (
    <>
      <Suspense fallback={<PageHeader title="Inicio" brand="logo" />}>
        <Header />
      </Suspense>
      <Suspense fallback={<div className="h-72 animate-pulse rounded-xl bg-muted" aria-busy="true" />}>
        <Dashboard />
      </Suspense>
    </>
  );
}

async function Header() {
  await requireUser();
  // Primera vez: te llevo al asistente de carga inicial (se puede saltear).
  if (!(await getAppData()).onboardingCompleted) redirect("/onboarding");
  return <PageHeader title="Inicio" brand="logo" subtitle={formatLongDate(todayInBuenosAires())} />;
}

async function Dashboard() {
  const [data, app] = await Promise.all([getPlanning(), getAppData()]);
  const { today, input, cashOutCents } = data;
  const current = monthOf(today);
  const next = addMonthsISO(current, 1);
  const year = today.slice(0, 4);

  const plan = buildMonthPlan(input, current);
  const nextPlan = buildMonthPlan(input, next);
  const available = availableThisMonth({
    today,
    incomeCents: plan.incomeCents,
    cashOutCents,
    pendingCents: plan.pendingCents,
  });
  const nextCards = nextPlan.commitments.filter((c) => c.group === "card" || c.group === "third_party");
  const nextCardsCents = nextCards.reduce((sum, c) => sum + c.amountCents, 0);

  const limit = addDaysISO(today, 7);
  const upcoming = [...plan.commitments, ...nextPlan.commitments]
    .filter((c) => c.pendingCents > 0 && c.date <= limit)
    .sort((a, b) => a.date.localeCompare(b.date));
  const accounts = app.paymentMethods.filter((m) => !m.archived && m.type !== "credit_card");
  const methods = app.paymentMethods.filter((m) => !m.archived);
  const negative = available.availableCents < 0;
  // Los tres presupuestos más cerca del límite (ya vienen ordenados).
  const topBudgets = data.budgets.budgets.filter((b) => b.spentCents > 0).slice(0, 3);

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-xl border p-4">
        <p className="text-sm text-muted-foreground">Disponible este mes</p>
        <p className={cn("text-4xl font-semibold tabular-nums", negative && "text-red-600 dark:text-red-400")}>
          {formatMoney(available.availableCents)}
        </p>
        <p className="mt-1 text-base">
          {negative ? (
            "Te pasaste: lo que falta pagar supera lo que te queda."
          ) : (
            <>
              Podés gastar{" "}
              <span className="font-semibold tabular-nums">{formatMoney(available.perDayCents)}</span>{" "}
              por día
              <span className="text-muted-foreground">
                {" "}
                · {available.daysLeft === 1 ? "queda 1 día" : `quedan ${available.daysLeft} días`}
              </span>
            </>
          )}
        </p>
        <dl className="mt-3 grid grid-cols-3 gap-2 border-t pt-3 text-sm">
          <div>
            <dt className="text-muted-foreground">Ingresos</dt>
            <dd className="font-medium tabular-nums">{formatMoney(plan.incomeCents)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Ya salió</dt>
            <dd className="font-medium tabular-nums">{formatMoney(cashOutCents)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Falta pagar</dt>
            <dd className="font-medium tabular-nums">{formatMoney(plan.pendingCents)}</dd>
          </div>
        </dl>
        {plan.incomeCents === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Todavía no cargaste tu sueldo.{" "}
            <Link href="/ajustes/ingresos" className="font-medium text-foreground underline underline-offset-4">
              Cargalo acá
            </Link>
            .
          </p>
        ) : null}
      </section>

      <Link
        href={`/planificar?mes=${next}`}
        className="flex items-center gap-3 rounded-xl border p-4 active:bg-muted"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-muted-foreground">
            Ya comprometiste con las tarjetas para {formatMonth(next).split(" ")[0]}
          </span>
          <span className="block text-2xl font-semibold tabular-nums">{formatMoney(nextCardsCents)}</span>
          <span className="block text-sm text-muted-foreground">
            Libre del mes que viene: {formatMoney(nextPlan.freeCents)}
          </span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      </Link>

      <section>
        <div className="mb-2 flex items-center justify-between px-1">
          <h2 className="text-sm font-medium text-muted-foreground">Próximos vencimientos (7 días)</h2>
          <Link
            href="/calendario"
            className="-my-2 flex min-h-11 items-center gap-1 text-sm font-medium underline underline-offset-4"
          >
            <CalendarDays className="size-4" aria-hidden />
            Calendario
          </Link>
        </div>
        {upcoming.length === 0 ? (
          <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
            No te vence nada en los próximos 7 días.
          </p>
        ) : (
          <ul className="divide-y overflow-hidden rounded-xl border">
            {upcoming.map((item) => (
              <li key={item.key} className="flex items-center gap-3 p-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{item.label}</span>
                  <span
                    className={cn(
                      "block text-sm",
                      item.date < today ? "font-medium text-red-600 dark:text-red-400" : "text-muted-foreground",
                    )}
                  >
                    {item.date < today
                      ? `Venció el ${formatShortDate(item.date, year)}`
                      : item.date === today
                        ? "Vence hoy"
                        : `Vence el ${formatShortDate(item.date, year)}`}
                    {" · "}
                    <span className="tabular-nums">{formatMoney(item.pendingCents)}</span>
                  </span>
                </span>
                <PayButton
                  item={item}
                  accounts={accounts}
                  methods={methods}
                  defaultMethodId={app.lastPaymentMethodId}
                  payee={
                    item.group === "third_party"
                      ? (data.ledgers.find((l) => item.ref.type === "statement" && l.card.id === item.ref.cardId)
                          ?.card.holderName ?? null)
                      : null
                  }
                  billMethodId={
                    item.ref.type === "bill"
                      ? (data.bills.bills.find((b) => item.ref.type === "bill" && b.id === item.ref.billId)
                          ?.paymentMethodId ?? null)
                      : null
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between px-1">
          <h2 className="text-sm font-medium text-muted-foreground">Presupuestos más cerca del límite</h2>
          <Link
            href="/presupuestos"
            className="-my-2 flex min-h-11 items-center text-sm font-medium underline underline-offset-4"
          >
            Ver todos
          </Link>
        </div>
        {topBudgets.length === 0 ? (
          <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
            {data.budgets.budgets.length === 0
              ? "Todavía no armaste presupuestos por categoría."
              : "Todavía no gastaste en ninguna categoría con presupuesto este mes."}
          </p>
        ) : (
          <ul className="divide-y overflow-hidden rounded-xl border">
            {topBudgets.map((budget) => (
              <li key={budget.categoryId} className="p-3">
                <BudgetBar
                  budget={budget}
                  name={app.categories.find((c) => c.id === budget.categoryId)?.name ?? "Categoría"}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

const payProps = { className: "h-10 shrink-0 px-5" } as const;

function PayButton({
  item,
  accounts,
  methods,
  defaultMethodId,
  payee,
  billMethodId,
}: {
  item: Commitment;
  accounts: PaymentMethod[];
  methods: PaymentMethod[];
  defaultMethodId: string | null;
  payee: string | null;
  billMethodId: string | null;
}) {
  const { ref } = item;
  if (ref.type === "bill" && ref.occurrenceId) {
    return (
      <PaymentForm
        trigger="Pagar"
        triggerProps={payProps}
        title={`Pagar ${item.label}`}
        defaultAmountCents={item.pendingCents}
        methods={methods}
        defaultMethodId={billMethodId ?? defaultMethodId}
        hint="Poné lo que pagaste de verdad; el estimado es solo una guía."
        action={payBill.bind(null, ref.occurrenceId)}
      />
    );
  }
  if (ref.type === "debt") {
    return (
      <PaymentForm
        trigger="Pagar"
        triggerProps={payProps}
        title={`Pago a ${item.label}`}
        amountLabel="Monto"
        methodLabel="De dónde sale la plata"
        defaultAmountCents={item.detail[0]?.amountCents ?? item.pendingCents}
        methods={accounts}
        defaultMethodId={defaultMethodId}
        hint="No cuenta como gasto nuevo: es plata que sale para cancelar deuda."
        action={payDebt.bind(null, ref.debtId)}
      />
    );
  }
  if (ref.type === "statement" && ref.statementId) {
    return (
      <PayStatementForm
        statementId={ref.statementId}
        outstandingCents={item.pendingCents}
        accounts={accounts}
        defaultAccountId={defaultMethodId}
        payeeName={payee}
        triggerProps={payProps}
      />
    );
  }
  return (
    <Link
      href={
        ref.type === "statement"
          ? `/tarjetas/${ref.cardId}`
          : ref.type === "goal"
            ? "/presupuestos"
            : "/fijos"
      }
      className="flex h-10 shrink-0 items-center rounded-lg border px-4 text-sm font-medium"
    >
      Ver
    </Link>
  );
}
