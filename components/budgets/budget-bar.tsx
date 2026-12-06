import type { BudgetProgress } from "@/lib/domain/budgets";
import { formatMoney } from "@/lib/domain/money";
import { cn } from "@/lib/utils";

const BAR: Record<BudgetProgress["level"], string> = {
  ok: "bg-emerald-500",
  warn: "bg-amber-500",
  over: "bg-red-500",
};

/** Barra de avance de un presupuesto, con el texto de cuánto queda. */
export function BudgetBar({ budget, name }: { budget: BudgetProgress; name: string }) {
  const percent = Math.round(budget.ratio * 100);
  return (
    <div className="min-w-0 flex-1">
      <div className="flex items-baseline justify-between gap-2">
        <span className="truncate font-medium">{name}</span>
        <span className="shrink-0 text-sm tabular-nums">
          {formatMoney(budget.spentCents)}{" "}
          <span className="text-muted-foreground">de {formatMoney(budget.monthlyCents)}</span>
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={`Presupuesto de ${name}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(percent, 100)}
        className="mt-2 h-2 overflow-hidden rounded-full bg-muted"
      >
        <div
          className={cn("h-full rounded-full", BAR[budget.level])}
          style={{ width: `${Math.min(percent, 100)}%` }}
        />
      </div>
      <p
        className={cn(
          "mt-1 text-sm",
          budget.level === "over"
            ? "font-medium text-red-600 dark:text-red-400"
            : budget.level === "warn"
              ? "font-medium text-amber-700 dark:text-amber-400"
              : "text-muted-foreground",
        )}
      >
        {budget.level === "over"
          ? `Te pasaste por ${formatMoney(-budget.remainingCents)} (${percent}%)`
          : `Usaste el ${percent}% · te quedan ${formatMoney(budget.remainingCents)}`}
      </p>
    </div>
  );
}
