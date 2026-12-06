import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { CalendarDays, ChevronDown, TrendingDown } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { MonthTabs } from "@/components/planning/month-tabs";
import { addMonthsISO, formatMonth, formatShortDate, isISOMonth, monthOf } from "@/lib/domain/dates";
import { formatMoney, formatMoneyCompact, formatMoneyShort } from "@/lib/domain/money";
import { buildHorizon, buildMonthPlan, releases, type Commitment, type MonthPlan } from "@/lib/domain/planning";
import { getPlanning } from "@/lib/queries/planning";
import { planMonths } from "@/lib/server/planning";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Planificar" };

export default function PlanificarPage({ searchParams }: PageProps<"/planificar">) {
  return (
    <>
      <PageHeader title="Planificar" subtitle="Cuánto vas a pagar y cuánto te queda libre" />
      <Suspense fallback={<div className="h-80 animate-pulse rounded-xl bg-muted" aria-busy="true" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Content({ searchParams }: Pick<PageProps<"/planificar">, "searchParams">) {
  const [{ mes }, data] = await Promise.all([searchParams, getPlanning()]);
  const { today, input, endings, variableBudgetsCents } = data;
  const current = monthOf(today);
  const months = planMonths(today);
  const requested = Array.isArray(mes) ? mes[0] : mes;
  const month =
    requested && isISOMonth(requested) && months.includes(requested)
      ? requested
      : addMonthsISO(current, 1);
  const isCurrent = month === current;
  const year = today.slice(0, 4);

  const plan = buildMonthPlan(input, month);
  const horizon = buildHorizon(input, addMonthsISO(current, 1), 6);
  const notices = releases(endings, horizon.map((p) => p.month));
  const noIncome = plan.incomeCents === 0;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <MonthTabs basePath="/planificar" months={months} selected={month} currentMonth={current} />

        <section className="rounded-xl border p-4">
          <p className="text-sm text-muted-foreground first-letter:uppercase">
            Libre en {formatMonth(month)}
          </p>
          <p
            className={cn(
              "text-4xl font-semibold tabular-nums",
              plan.freeCents < 0 && "text-red-600 dark:text-red-400",
            )}
          >
            {formatMoney(plan.freeCents)}
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-3 border-t pt-3 text-sm">
            <div>
              <dt className="text-muted-foreground">Ingresos</dt>
              <dd className="text-base font-medium tabular-nums">{formatMoney(plan.incomeCents)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Compromisos</dt>
              <dd className="text-base font-medium tabular-nums">{formatMoney(plan.committedCents)}</dd>
            </div>
          </dl>
          {variableBudgetsCents > 0 ? (
            <p className="mt-3 border-t pt-3 text-sm">
              <span className="text-muted-foreground">
                Después de reservar {formatMoney(variableBudgetsCents)} de presupuestos:{" "}
              </span>
              <span
                className={cn(
                  "font-semibold tabular-nums",
                  plan.freeCents - variableBudgetsCents < 0 && "text-red-600 dark:text-red-400",
                )}
              >
                {formatMoney(plan.freeCents - variableBudgetsCents)}
              </span>
            </p>
          ) : null}
          {plan.freeCents < 0 ? (
            <p className="mt-3 text-sm font-medium text-red-600 dark:text-red-400">
              Los compromisos superan a los ingresos de este mes.
            </p>
          ) : null}
          {noIncome ? (
            <p className="mt-3 text-sm text-muted-foreground">
              Todavía no cargaste tu sueldo.{" "}
              <Link href="/ajustes/ingresos" className="font-medium text-foreground underline underline-offset-4">
                Cargalo acá
              </Link>{" "}
              para ver cuánto te queda libre.
            </p>
          ) : null}
        </section>
      </div>

      {isCurrent && plan.commitments.length > 0 ? <PlannedVsReal plan={plan} /> : null}

      <section>
        <h2 className="mb-2 px-1 text-sm font-medium text-muted-foreground">Ingresos esperados</h2>
        {plan.incomes.length === 0 ? (
          <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
            No hay ingresos esperados este mes.
          </p>
        ) : (
          <ul className="divide-y overflow-hidden rounded-xl border">
            {plan.incomes.map((income) => (
              <li key={income.key} className="flex items-baseline justify-between gap-2 p-3">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{income.label}</span>
                  <span className="block text-sm text-muted-foreground">
                    {income.receivedCents !== null
                      ? "Ya lo cobraste"
                      : `Lo esperás el ${formatShortDate(income.date, year)}`}
                  </span>
                </span>
                <span className="shrink-0 font-medium tabular-nums">{formatMoney(income.amountCents)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-2 px-1 text-sm font-medium text-muted-foreground">Compromisos</h2>
        {plan.groups.length === 0 ? (
          <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
            No tenés nada comprometido para este mes. Cargá tus gastos fijos, tarjetas y deudas
            desde «Más».
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {plan.groups.map((group) => (
              <details key={group.group} className="group overflow-hidden rounded-xl border" open={plan.groups.length <= 2}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 p-3 [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center gap-2 font-medium">
                    <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
                    {group.label}
                    <span className="text-sm font-normal text-muted-foreground">({group.items.length})</span>
                  </span>
                  <span className="font-semibold tabular-nums">{formatMoney(group.totalCents)}</span>
                </summary>
                <ul className="divide-y border-t">
                  {group.items.map((item) => (
                    <li key={item.key}>
                      <CommitmentRow item={item} year={year} showStatus={isCurrent} />
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        )}
      </section>

      <Horizon horizon={horizon} selected={month} />

      {notices.length > 0 ? (
        <section>
          <h2 className="mb-2 px-1 text-sm font-medium text-muted-foreground">Cuotas que terminan</h2>
          <ul className="flex flex-col gap-2">
            {notices.map((notice) => (
              <li key={notice.month} className="flex gap-3 rounded-xl border p-3">
                <TrendingDown className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                <span className="min-w-0 text-sm">
                  <span className="block font-medium">
                    En {formatMonth(notice.month).split(" ")[0]} se liberan {formatMoney(notice.amountCents)}
                  </span>
                  <span className="block text-muted-foreground">
                    Terminás de pagar: {notice.labels.join(", ")}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <Link
        href={`/calendario?mes=${month}`}
        className="flex h-12 items-center justify-center gap-2 rounded-lg border text-base font-medium active:bg-muted"
      >
        <CalendarDays className="size-5" aria-hidden />
        Ver calendario de vencimientos
      </Link>
    </div>
  );
}

function CommitmentRow({ item, year, showStatus }: { item: Commitment; year: string; showStatus: boolean }) {
  const href =
    item.ref.type === "statement"
      ? item.ref.statementId
        ? `/tarjetas/${item.ref.cardId}/resumen/${item.ref.statementId}`
        : `/tarjetas/${item.ref.cardId}`
      : item.ref.type === "debt"
        ? "/deudas"
        : item.ref.type === "goal"
          ? "/presupuestos"
          : "/fijos";
  const paid = item.pendingCents === 0;
  return (
    <div className="p-3">
      <Link href={href} className="flex items-baseline justify-between gap-2">
        <span className="min-w-0">
          <span className="block truncate font-medium">{item.label}</span>
          <span className="block text-sm text-muted-foreground">
            {item.group === "goal" ? "Aporte del mes" : formatShortDate(item.date, year)}
            {showStatus && paid ? " · pagado" : ""}
            {showStatus && !paid && item.paidCents > 0 ? ` · pagaste ${formatMoney(item.paidCents)}` : ""}
          </span>
        </span>
        <span className={cn("shrink-0 font-medium tabular-nums", showStatus && paid && "text-muted-foreground")}>
          {formatMoney(item.amountCents)}
        </span>
      </Link>
      {item.detail.length > 1 || item.detail.some((d) => d.label.includes("estimado") || d.label === "Saldo anterior") ? (
        <ul className="mt-1 border-l-2 pl-3 text-sm text-muted-foreground">
          {item.detail.map((line) => (
            <li
              key={line.label}
              className={cn(
                "flex justify-between gap-2",
                line.label === "Saldo anterior" && "font-medium text-red-600 dark:text-red-400",
              )}
            >
              <span>{line.label}</span>
              <span className="tabular-nums">{formatMoney(line.amountCents)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function PlannedVsReal({ plan }: { plan: MonthPlan }) {
  const percent =
    plan.committedCents > 0 ? Math.min(100, Math.round((plan.paidCents / plan.committedCents) * 100)) : 0;
  const difference = plan.committedCents - plan.plannedCents;
  return (
    <section className="rounded-xl border p-4">
      <h2 className="font-medium">Planeado contra real</h2>
      <div
        role="progressbar"
        aria-label="Compromisos pagados"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="mt-3 h-2 overflow-hidden rounded-full bg-muted"
      >
        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${percent}%` }} />
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
        <div>
          <dt className="text-muted-foreground">Planeado</dt>
          <dd className="font-medium tabular-nums">{formatMoneyCompact(plan.plannedCents)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Ya pagaste</dt>
          <dd className="font-medium tabular-nums">{formatMoneyCompact(plan.paidCents)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Falta pagar</dt>
          <dd className="font-medium tabular-nums">{formatMoneyCompact(plan.pendingCents)}</dd>
        </div>
      </dl>
      {difference !== 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Con los montos reales, el mes te sale {formatMoney(Math.abs(difference))}{" "}
          {difference > 0 ? "más" : "menos"} de lo estimado.
        </p>
      ) : null}
    </section>
  );
}

function Horizon({ horizon, selected }: { horizon: MonthPlan[]; selected: string }) {
  const max = Math.max(...horizon.map((plan) => plan.committedCents), 1);
  if (horizon.every((plan) => plan.committedCents === 0)) return null;
  return (
    <section>
      <h2 className="mb-2 px-1 text-sm font-medium text-muted-foreground">
        Compromisos de los próximos 6 meses
      </h2>
      <ul className="flex h-44 items-end gap-2 rounded-xl border p-3">
        {horizon.map((plan) => {
          const height = Math.max(2, Math.round((plan.committedCents / max) * 100));
          const active = plan.month === selected;
          return (
            <li key={plan.month} className="h-full min-w-0 flex-1">
              <Link
                href={`/planificar?mes=${plan.month}`}
                aria-label={`${formatMonth(plan.month)}: ${formatMoney(plan.committedCents)}`}
                className="flex h-full flex-col items-center justify-end gap-1"
              >
                <span className="whitespace-nowrap text-[11px] font-medium tabular-nums">
                  {formatMoneyShort(plan.committedCents)}
                </span>
                <span
                  className={cn("w-full rounded-t-md", active ? "bg-highlight ring-1 ring-inset ring-highlight-foreground/60 dark:ring-0" : "bg-primary/35")}
                  style={{ height: `${height * 0.7}%` }}
                />
                <span className={cn("text-xs capitalize", active ? "font-semibold" : "text-muted-foreground")}>
                  {formatMonth(plan.month).slice(0, 3)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
