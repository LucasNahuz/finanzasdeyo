import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { MonthTabs } from "@/components/planning/month-tabs";
import { addMonthsISO, formatMonth, isISOMonth, monthOf, parseISODate } from "@/lib/domain/dates";
import { formatMoney } from "@/lib/domain/money";
import { calendarEvents, type CalendarEvent, type CalendarEventKind } from "@/lib/domain/planning";
import { dayInMonth } from "@/lib/domain/statements";
import { getPlanning } from "@/lib/queries/planning";
import { planMonths } from "@/lib/server/planning";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Calendario" };

const KINDS: Record<CalendarEventKind, { label: string; dot: string }> = {
  income: { label: "Cobros", dot: "bg-emerald-500" },
  fixed: { label: "Gastos fijos", dot: "bg-sky-500" },
  card: { label: "Tarjetas", dot: "bg-violet-500" },
  closing: { label: "Cierres de tarjeta", dot: "bg-zinc-400" },
  debt: { label: "Préstamos y deudas", dot: "bg-amber-500" },
  rent: { label: "Alquiler", dot: "bg-rose-500" },
};
const WEEKDAYS = ["L", "M", "X", "J", "V", "S", "D"];
const WEEKDAY_NAMES = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

export default function CalendarioPage({ searchParams }: PageProps<"/calendario">) {
  return (
    <>
      <PageHeader title="Calendario" backHref="/" />
      <Suspense fallback={<div className="h-80 animate-pulse rounded-xl bg-muted" aria-busy="true" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Content({ searchParams }: Pick<PageProps<"/calendario">, "searchParams">) {
  const [{ mes }, { today, input, rents }] = await Promise.all([searchParams, getPlanning()]);
  const current = monthOf(today);
  const months = [addMonthsISO(current, -1), ...planMonths(today)];
  const requested = Array.isArray(mes) ? mes[0] : mes;
  const month = requested && isISOMonth(requested) && months.includes(requested) ? requested : current;

  const events = calendarEvents(input, month, rents);
  const byDate = new Map<string, CalendarEvent[]>();
  for (const event of events) byDate.set(event.date, [...(byDate.get(event.date) ?? []), event]);

  const daysInMonth = Number(dayInMonth(month, 31).slice(8));
  // Semana que empieza el lunes.
  const offset = (parseISODate(`${month}-01`).getDay() + 6) % 7;
  const cells: Array<string | null> = [
    ...Array.from({ length: offset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`),
  ];
  const usedKinds = (Object.keys(KINDS) as CalendarEventKind[]).filter((kind) =>
    events.some((event) => event.kind === kind),
  );

  return (
    <div className="flex flex-col gap-5">
      <div>
        <MonthTabs basePath="/calendario" months={months} selected={month} currentMonth={current} />
        <h2 className="mb-2 px-1 text-lg font-semibold first-letter:uppercase">{formatMonth(month)}</h2>
        <div className="rounded-xl border p-2">
          <div className="grid grid-cols-7 text-center text-xs font-medium text-muted-foreground">
            {WEEKDAYS.map((day) => (
              <span key={day} className="py-1">
                {day}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {cells.map((date, index) =>
              date === null ? (
                <span key={`empty-${index}`} />
              ) : (
                <a
                  key={date}
                  href={byDate.has(date) ? `#dia-${date}` : undefined}
                  aria-label={
                    byDate.has(date)
                      ? `Día ${Number(date.slice(8))}: ${byDate.get(date)?.length} eventos`
                      : undefined
                  }
                  className={cn(
                    "flex h-12 flex-col items-center justify-center gap-1 rounded-lg text-sm tabular-nums",
                    date === today && "bg-primary font-semibold text-primary-foreground",
                    date < today && date !== today && "text-muted-foreground",
                  )}
                >
                  {Number(date.slice(8))}
                  <span className="flex h-1.5 gap-0.5">
                    {[...new Set((byDate.get(date) ?? []).map((event) => event.kind))].slice(0, 4).map((kind) => (
                      <span key={kind} className={cn("size-1.5 rounded-full", KINDS[kind].dot)} />
                    ))}
                  </span>
                </a>
              ),
            )}
          </div>
        </div>
        {usedKinds.length > 0 ? (
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 px-1 text-xs text-muted-foreground">
            {usedKinds.map((kind) => (
              <li key={kind} className="flex items-center gap-1.5">
                <span className={cn("size-2 rounded-full", KINDS[kind].dot)} aria-hidden />
                {KINDS[kind].label}
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {events.length === 0 ? (
        <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
          No hay vencimientos ni cobros este mes.
        </p>
      ) : (
        <ol className="flex flex-col gap-3">
          {[...byDate.entries()].map(([date, items]) => (
            <li key={date} id={`dia-${date}`} className="scroll-mt-4">
              <h3
                className={cn(
                  "mb-1 px-1 text-sm font-medium first-letter:uppercase",
                  date === today ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {WEEKDAY_NAMES[parseISODate(date).getDay()]} {Number(date.slice(8))}
                {date === today ? " · hoy" : ""}
              </h3>
              <ul className="divide-y overflow-hidden rounded-xl border">
                {items.map((event, index) => (
                  <li key={`${event.kind}-${event.label}-${index}`} className="flex items-center gap-3 p-3">
                    <span className={cn("size-2.5 shrink-0 rounded-full", KINDS[event.kind].dot)} aria-hidden />
                    <span className={cn("min-w-0 flex-1 truncate", event.done && "text-muted-foreground line-through")}>
                      {event.label}
                    </span>
                    {event.amountCents !== null ? (
                      <span
                        className={cn(
                          "shrink-0 font-medium tabular-nums",
                          event.kind === "income" && "text-emerald-600 dark:text-emerald-400",
                          event.done && "text-muted-foreground",
                        )}
                      >
                        {event.kind === "income" ? "+" : ""}
                        {formatMoney(event.amountCents)}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
