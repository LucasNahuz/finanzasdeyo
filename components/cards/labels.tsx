import { formatMonth } from "@/lib/domain/dates";
import type { StatementState, StatementStatus } from "@/lib/domain/statement-balance";
import { cn } from "@/lib/utils";

export const STATUS_LABELS: Record<StatementStatus, string> = {
  open: "Abierto",
  closed: "Cerrado",
  partial: "Pago parcial",
  paid: "Pagado",
  empty: "Sin consumos",
};

const STATUS_STYLES: Record<StatementStatus, string> = {
  open: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  closed: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  partial: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
  paid: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  empty: "bg-muted text-muted-foreground",
};

export function StatusBadge({ status }: { status: StatementStatus }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center rounded-full px-2 text-xs font-medium",
        STATUS_STYLES[status],
      )}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

/** "Resumen de diciembre 2026" */
export function statementTitle(statement: Pick<StatementState, "period">) {
  return `Resumen de ${formatMonth(statement.period)}`;
}
