import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { MovementFilters, type FilterValues } from "@/components/movements/movement-filters";
import { MovementRow } from "@/components/movements/movement-row";
import { formatDayLabel, isISOMonth, monthOf, todayInBuenosAires } from "@/lib/domain/dates";
import { formatMoney } from "@/lib/domain/money";
import { groupByDay, sumByKind } from "@/lib/domain/movements";
import { getAppData } from "@/lib/queries/app-data";
import { getMovements } from "@/lib/queries/movements";

export const metadata: Metadata = { title: "Movimientos" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function MovimientosPage({ searchParams }: PageProps<"/movimientos">) {
  return (
    <>
      <PageHeader title="Movimientos" />
      <Suspense fallback={<ListSkeleton />}>
        <Movements searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Movements({ searchParams }: Pick<PageProps<"/movimientos">, "searchParams">) {
  const params = await searchParams;
  const one = (key: string) => {
    const value = params[key];
    return typeof value === "string" ? value : "";
  };

  const today = todayInBuenosAires();
  const currentMonth = monthOf(today);
  const mes = one("mes");
  const tipo = one("tipo");
  const values: FilterValues = {
    mes: isISOMonth(mes) && mes <= currentMonth ? mes : currentMonth,
    tipo: tipo === "expense" || tipo === "income" ? tipo : "",
    cat: UUID.test(one("cat")) ? one("cat") : "",
    medio: UUID.test(one("medio")) ? one("medio") : "",
    q: one("q").trim().slice(0, 80),
  };

  const [appData, movements] = await Promise.all([
    getAppData(),
    getMovements({
      month: values.mes,
      kind: values.tipo === "" ? undefined : (values.tipo as "expense" | "income"),
      categoryId: values.cat || undefined,
      paymentMethodId: values.medio || undefined,
      search: values.q || undefined,
    }),
  ]);

  const categories = new Map(appData.categories.map((c) => [c.id, c]));
  const methods = new Map(appData.paymentMethods.map((m) => [m.id, m.name]));
  const totals = sumByKind(movements);
  const groups = groupByDay(movements);
  const filtered = Boolean(values.tipo || values.cat || values.medio || values.q);

  return (
    <div className="flex flex-col gap-4">
      <MovementFilters
        key={values.q}
        values={values}
        currentMonth={currentMonth}
        categories={appData.categories}
        paymentMethods={appData.paymentMethods}
      />

      <dl className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border p-3">
          <dt className="text-sm text-muted-foreground">Gastos</dt>
          <dd className="text-lg font-semibold tabular-nums">{formatMoney(totals.expenseCents)}</dd>
        </div>
        <div className="rounded-xl border p-3">
          <dt className="text-sm text-muted-foreground">Ingresos</dt>
          <dd className="text-lg font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatMoney(totals.incomeCents)}
          </dd>
        </div>
      </dl>

      {groups.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          {filtered
            ? "No hay movimientos con esos filtros."
            : "Todavía no cargaste nada este mes. Tocá el + para cargar un gasto."}
        </p>
      ) : (
        groups.map((group) => (
          <section key={group.date} aria-label={formatDayLabel(group.date, today)}>
            <h2 className="mb-1 flex items-baseline justify-between px-1 text-sm text-muted-foreground">
              <span className="font-medium first-letter:uppercase">
                {formatDayLabel(group.date, today)}
              </span>
              {group.expenseCents > 0 ? (
                <span className="tabular-nums">{formatMoney(group.expenseCents)}</span>
              ) : null}
            </h2>
            <ul className="divide-y overflow-hidden rounded-xl border">
              {group.items.map((movement) => (
                <li key={movement.id}>
                  <MovementRow
                    movement={movement}
                    category={movement.categoryId ? categories.get(movement.categoryId) : undefined}
                    methodName={
                      movement.paymentMethodId ? methods.get(movement.paymentMethodId) : undefined
                    }
                  />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true">
      <div className="h-10 animate-pulse rounded-full bg-muted" />
      <div className="h-16 animate-pulse rounded-xl bg-muted" />
      <div className="h-40 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
