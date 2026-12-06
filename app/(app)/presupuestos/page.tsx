import type { Metadata } from "next";
import { Suspense } from "react";
import { Pencil, Plus } from "lucide-react";
import { BudgetBar } from "@/components/budgets/budget-bar";
import {
  ArchiveGoalButton,
  BudgetForm,
  GoalForm,
  GoalMovementForm,
} from "@/components/budgets/budget-forms";
import { DeleteButton } from "@/components/cards/statement-forms";
import { PageHeader } from "@/components/layout/page-header";
import { formatMonth, formatShortDate } from "@/lib/domain/dates";
import { formatMoney } from "@/lib/domain/money";
import { getAppData } from "@/lib/queries/app-data";
import { getPlanning } from "@/lib/queries/planning";
import type { GoalView } from "@/lib/server/budgets";
import type { PaymentMethod } from "@/lib/types";

export const metadata: Metadata = { title: "Presupuestos y metas" };

export default function PresupuestosPage() {
  return (
    <>
      <PageHeader title="Presupuestos y metas" backHref="/mas" />
      <Suspense fallback={<div className="h-60 animate-pulse rounded-xl bg-muted" aria-busy="true" />}>
        <Content />
      </Suspense>
    </>
  );
}

const addProps = { variant: "outline", className: "h-12 text-base" } as const;

async function Content() {
  const [{ today, budgets, goals }, app] = await Promise.all([getPlanning(), getAppData()]);
  const year = today.slice(0, 4);
  const categoryName = (id: string) => app.categories.find((c) => c.id === id)?.name ?? "Categoría";
  const withBudget = new Set(budgets.budgets.map((b) => b.categoryId));
  const available = app.categories.filter(
    (c) => c.kind === "expense" && !c.archived && !withBudget.has(c.id),
  );
  const accounts = app.paymentMethods.filter((m) => !m.archived && m.type !== "credit_card");
  const active = goals.filter((goal) => !goal.archived);
  const archived = goals.filter((goal) => goal.archived);
  const totalBudget = budgets.budgets.reduce((sum, b) => sum + b.monthlyCents, 0);
  const totalSpent = budgets.budgets.reduce((sum, b) => sum + b.spentCents, 0);

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between px-1">
          <h2 className="text-lg font-semibold">Presupuestos</h2>
          <span className="text-sm text-muted-foreground first-letter:uppercase">
            {formatMonth(budgets.month)}
          </span>
        </div>
        {budgets.budgets.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            Poné un tope mensual a las categorías donde querés controlarte (súper, salidas,
            delivery) y te aviso cuando llegues al 80% y al 100%.
          </p>
        ) : (
          <>
            <p className="px-1 text-sm text-muted-foreground">
              Gastaste {formatMoney(totalSpent)} de {formatMoney(totalBudget)} presupuestados. Las
              compras en cuotas cuentan una cuota por mes.
            </p>
            <ul className="divide-y overflow-hidden rounded-xl border">
              {budgets.budgets.map((budget) => (
                <li key={budget.categoryId} className="flex items-start gap-1 py-3 pl-3 pr-1">
                  <BudgetBar budget={budget} name={categoryName(budget.categoryId)} />
                  <BudgetForm
                    budget={{ ...budget, categoryName: categoryName(budget.categoryId) }}
                    categories={[]}
                    trigger={<Pencil className="size-4 text-muted-foreground" aria-hidden />}
                    triggerProps={{
                      variant: "ghost",
                      size: "icon-lg",
                      "aria-label": `Editar presupuesto de ${categoryName(budget.categoryId)}`,
                    }}
                  />
                </li>
              ))}
            </ul>
          </>
        )}
        {available.length > 0 ? (
          <BudgetForm
            categories={available}
            trigger={
              <>
                <Plus aria-hidden />
                Agregar presupuesto
              </>
            }
            triggerProps={addProps}
          />
        ) : null}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="px-1 text-lg font-semibold">Ahorro y metas</h2>
        {active.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            Creá una meta (por ejemplo, un fondo de emergencia) con un aporte mensual y lo sumo a
            tus compromisos del mes.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {active.map((goal) => (
              <li key={goal.id}>
                <GoalCard
                  goal={goal}
                  accounts={accounts}
                  defaultAccountId={app.lastPaymentMethodId}
                  year={year}
                />
              </li>
            ))}
          </ul>
        )}
        <GoalForm
          trigger={
            <>
              <Plus aria-hidden />
              Agregar meta
            </>
          }
          triggerProps={addProps}
        />
        {archived.length > 0 ? (
          <div>
            <h3 className="mb-2 px-1 text-sm font-medium text-muted-foreground">Archivadas</h3>
            <ul className="divide-y overflow-hidden rounded-xl border">
              {archived.map((goal) => (
                <li key={goal.id} className="flex items-center justify-between gap-2 p-3 text-muted-foreground">
                  <span className="truncate">
                    {goal.name} · {formatMoney(goal.summary.savedCents)}
                  </span>
                  <ArchiveGoalButton goalId={goal.id} archived />
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
    </div>
  );
}

function GoalCard({
  goal,
  accounts,
  defaultAccountId,
  year,
}: {
  goal: GoalView;
  accounts: PaymentMethod[];
  defaultAccountId: string | null;
  year: string;
}) {
  const { summary, input } = goal;
  const percent = Math.round(summary.progress * 100);
  return (
    <article className="flex flex-col gap-3 rounded-xl border p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate font-semibold">{goal.name}</h3>
          <p className="text-sm text-muted-foreground">
            {input.monthlyCents > 0 ? `Aporte de ${formatMoney(input.monthlyCents)} por mes` : "Sin aporte mensual"}
            {input.targetDate ? ` · para el ${formatShortDate(input.targetDate, year)}` : ""}
          </p>
        </div>
        <GoalForm
          goal={goal}
          trigger={<Pencil className="size-4 text-muted-foreground" aria-hidden />}
          triggerProps={{ variant: "ghost", size: "icon-lg", "aria-label": `Editar ${goal.name}` }}
        />
      </div>

      <div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-2xl font-semibold tabular-nums">{formatMoney(summary.savedCents)}</span>
          <span className="text-sm text-muted-foreground">de {formatMoney(input.targetCents)}</span>
        </div>
        <div
          role="progressbar"
          aria-label={`Avance de ${goal.name}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="mt-2 h-2 overflow-hidden rounded-full bg-muted"
        >
          <div className="h-full rounded-full bg-emerald-500" style={{ width: `${percent}%` }} />
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {summary.reached
            ? "¡Llegaste a la meta!"
            : `${percent}% · te faltan ${formatMoney(summary.remainingCents)}`}
        </p>
      </div>

      {!summary.reached ? (
        <ul className="flex flex-col gap-1 text-sm">
          {input.monthlyCents > 0 ? (
            <li>
              {summary.pendingThisMonthCents > 0
                ? `Este mes te falta aportar ${formatMoney(summary.pendingThisMonthCents)}.`
                : "Ya hiciste el aporte de este mes."}
            </li>
          ) : null}
          {summary.etaMonth ? <li>A este ritmo llegás en {formatMonth(summary.etaMonth)}.</li> : null}
          {summary.neededMonthlyCents !== null ? (
            <li className="text-muted-foreground">
              Para llegar a la fecha necesitás {formatMoney(summary.neededMonthlyCents)} por mes.
            </li>
          ) : null}
        </ul>
      ) : null}

      <div className="flex items-center justify-between gap-3">
        <ArchiveGoalButton goalId={goal.id} archived={false} />
        <GoalMovementForm
          goal={goal}
          accounts={accounts}
          defaultAccountId={defaultAccountId}
          triggerProps={{ className: "h-10 px-5" }}
        />
      </div>

      {goal.movements.length > 0 ? (
        <details className="text-sm">
          <summary className="cursor-pointer py-1 font-medium text-muted-foreground">
            Movimientos ({goal.movements.length})
          </summary>
          <ul className="divide-y">
            {goal.movements.map((movement) => (
              <li key={movement.id} className="flex items-center justify-between gap-2 py-1">
                <span>
                  {formatShortDate(movement.date, year)} ·{" "}
                  {movement.kind === "savings_deposit" ? "Aporte" : "Retiro"}
                </span>
                <span className="flex items-center gap-1 tabular-nums">
                  {movement.kind === "savings_deposit" ? "+" : "−"}
                  {formatMoney(movement.amountCents)}
                  <DeleteButton kind="transaction" id={movement.id} label="Borrar movimiento" />
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </article>
  );
}
