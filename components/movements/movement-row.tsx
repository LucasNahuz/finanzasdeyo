"use client";

import { ArrowLeftRight } from "lucide-react";
import { CategoryIcon } from "@/components/category-icon";
import { useQuickAdd } from "@/components/quick-add/quick-add-provider";
import { formatMoney } from "@/lib/domain/money";
import type { Category, Movement, MovementKind } from "@/lib/types";
import { cn } from "@/lib/utils";

const KIND_LABELS: Record<MovementKind, string> = {
  expense: "Gasto",
  income: "Ingreso",
  card_payment: "Pago de tarjeta",
  debt_payment: "Pago de deuda",
  savings_deposit: "Aporte a meta",
  savings_withdrawal: "Retiro de meta",
};

export function MovementRow({
  movement,
  category,
  methodName,
}: {
  movement: Movement;
  category: Category | undefined;
  methodName: string | undefined;
}) {
  const { openEdit } = useQuickAdd();
  const editable =
    (movement.kind === "expense" || movement.kind === "income") &&
    (movement.firstInstallmentNumber ?? 1) <= 1;
  const cuotas = movement.installmentsCount ?? 1;
  const title = movement.description ?? category?.name ?? KIND_LABELS[movement.kind];
  const subtitle = [
    movement.description ? category?.name : null,
    methodName,
    cuotas > 1 ? `${cuotas} cuotas` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const isIncome = movement.kind === "income" || movement.kind === "savings_withdrawal";

  const content = (
    <>
      {category ? (
        <CategoryIcon icon={category.icon} color={category.color} />
      ) : (
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <ArrowLeftRight className="size-5" aria-hidden />
        </span>
      )}
      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate font-medium">{title}</span>
        {subtitle ? (
          <span className="block truncate text-sm text-muted-foreground">{subtitle}</span>
        ) : null}
      </span>
      <span
        className={cn(
          "shrink-0 font-medium tabular-nums",
          isIncome && "text-emerald-600 dark:text-emerald-400",
        )}
      >
        {isIncome ? "+ " : ""}
        {formatMoney(movement.amountCents)}
      </span>
    </>
  );

  const className = "flex w-full items-center gap-3 px-3 py-2.5";
  return editable ? (
    <button
      type="button"
      onClick={() => openEdit(movement)}
      className={cn(className, "transition-colors active:bg-muted")}
    >
      {content}
    </button>
  ) : (
    <div className={className}>{content}</div>
  );
}
