import Link from "next/link";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { parseISODate, type ISOMonth } from "@/lib/domain/dates";
import { cn } from "@/lib/utils";

/** Selector de mes con chips que se desplazan de costado. */
export function MonthTabs({
  basePath,
  months,
  selected,
  currentMonth,
}: {
  basePath: string;
  months: ISOMonth[];
  selected: ISOMonth;
  currentMonth: ISOMonth;
}) {
  return (
    <nav aria-label="Mes" className="-mx-4 mb-5 overflow-x-auto px-4 [scrollbar-width:none]">
      <ul className="flex gap-2">
        {months.map((month) => {
          const date = parseISODate(`${month}-01`);
          const label = format(date, month.slice(0, 4) === currentMonth.slice(0, 4) ? "MMM" : "MMM yy", {
            locale: es,
          });
          return (
            <li key={month}>
              <Link
                href={`${basePath}?mes=${month}`}
                aria-current={month === selected ? "page" : undefined}
                className={cn(
                  "block h-10 whitespace-nowrap leading-10 rounded-full border px-4 text-sm font-medium first-letter:uppercase",
                  month === selected
                    ? "border-primary bg-primary text-primary-foreground"
                    : "text-muted-foreground active:bg-muted",
                )}
              >
                {month === currentMonth ? "Este mes" : label.replace(".", "")}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
