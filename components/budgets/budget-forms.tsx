"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { AmountInput } from "@/components/amount-input";
import { Field, FormDrawer, inputClass } from "@/components/form-drawer";
import type { Button } from "@/components/ui/button";
import {
  addGoalMovement,
  deleteBudget,
  saveBudget,
  saveGoal,
  setGoalArchived,
} from "@/lib/actions/budgets";
import { todayInBuenosAires } from "@/lib/domain/dates";
import { centsToInput, parseAmount } from "@/lib/domain/money";
import type { GoalView } from "@/lib/server/budgets";
import type { Category, PaymentMethod } from "@/lib/types";
import { cn } from "@/lib/utils";

type TriggerProps = React.ComponentProps<typeof Button>;

export function BudgetForm({
  budget,
  categories,
  trigger,
  triggerProps,
}: {
  /** Presupuesto existente, o una categoría sugerida con monto 0 (la categoría queda fija). */
  budget?: { categoryId: string; monthlyCents: number; categoryName: string };
  /** Categorías que todavía no tienen presupuesto. */
  categories: Category[];
  trigger: React.ReactNode;
  triggerProps?: TriggerProps;
}) {
  const [categoryId, setCategoryId] = useState("");
  const [amount, setAmount] = useState("");

  return (
    <FormDrawer
      trigger={trigger}
      triggerProps={triggerProps}
      title={budget ? `Presupuesto de ${budget.categoryName}` : "Nuevo presupuesto"}
      successMessage="Presupuesto guardado"
      onOpen={() => {
        setCategoryId(budget?.categoryId ?? "");
        setAmount(budget && budget.monthlyCents > 0 ? centsToInput(budget.monthlyCents) : "");
      }}
      onSubmit={() => {
        const monthlyCents = parseAmount(amount);
        if (!categoryId) return "Elegí una categoría.";
        if (monthlyCents === null || monthlyCents <= 0) return "Ingresá el monto mensual.";
        return saveBudget({ categoryId, monthlyCents });
      }}
    >
      {budget ? null : (
        <Field label="Categoría" htmlFor="budget-category">
          <select
            id="budget-category"
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
            className={inputClass}
          >
            <option value="">Elegí una</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field
        label="Cuánto querés gastar por mes"
        htmlFor="budget-amount"
        hint="Te aviso cuando llegues al 80% y al 100%."
      >
        <AmountInput id="budget-amount" value={amount} onChange={setAmount} />
      </Field>
      {budget && budget.monthlyCents > 0 ? (
        <button
          type="button"
          className="inline-flex min-h-11 items-center self-start text-sm font-medium text-muted-foreground underline underline-offset-4"
          onClick={async () => {
            const result = await deleteBudget(budget.categoryId);
            if (result.ok) toast("Presupuesto quitado");
            else toast.error(result.error);
          }}
        >
          Quitar este presupuesto
        </button>
      ) : null}
    </FormDrawer>
  );
}

export function GoalForm({
  goal,
  trigger,
  triggerProps,
}: {
  goal?: GoalView;
  trigger: React.ReactNode;
  triggerProps?: TriggerProps;
}) {
  const initial = () => ({
    name: goal?.name ?? "",
    target: goal ? centsToInput(goal.input.targetCents) : "",
    targetDate: goal?.input.targetDate ?? "",
    monthly: goal?.input.monthlyCents ? centsToInput(goal.input.monthlyCents) : "",
  });
  const [form, setForm] = useState(initial);
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  return (
    <FormDrawer
      trigger={trigger}
      triggerProps={triggerProps}
      title={goal ? "Editar meta" : "Nueva meta de ahorro"}
      successMessage={goal ? "Meta actualizada" : "Meta creada"}
      onOpen={() => setForm(initial())}
      onSubmit={() => {
        const targetCents = parseAmount(form.target);
        if (targetCents === null || targetCents <= 0) return "Ingresá el monto objetivo.";
        const monthlyCents = form.monthly.trim() === "" ? 0 : parseAmount(form.monthly);
        if (monthlyCents === null) return "El aporte mensual no es un monto válido.";
        return saveGoal(goal?.id ?? null, {
          name: form.name,
          targetCents,
          targetDate: form.targetDate || null,
          monthlyCents,
        });
      }}
    >
      <Field label="Nombre" htmlFor="goal-name">
        <input
          id="goal-name"
          value={form.name}
          maxLength={60}
          placeholder="Ej. Fondo de emergencia"
          onChange={(event) => set("name", event.target.value)}
          className={inputClass}
        />
      </Field>
      <Field label="Monto objetivo" htmlFor="goal-target">
        <AmountInput id="goal-target" value={form.target} onChange={(v) => set("target", v)} />
      </Field>
      <Field
        label="Aporte mensual planificado (opcional)"
        htmlFor="goal-monthly"
        hint="Cuenta como compromiso en Planificar, igual que un gasto fijo."
      >
        <AmountInput id="goal-monthly" value={form.monthly} onChange={(v) => set("monthly", v)} />
      </Field>
      <Field label="Fecha objetivo (opcional)" htmlFor="goal-date">
        <input
          id="goal-date"
          type="date"
          value={form.targetDate}
          onChange={(event) => set("targetDate", event.target.value)}
          className={inputClass}
        />
      </Field>
    </FormDrawer>
  );
}

export function GoalMovementForm({
  goal,
  accounts,
  defaultAccountId,
  triggerProps,
}: {
  goal: GoalView;
  accounts: PaymentMethod[];
  defaultAccountId: string | null;
  triggerProps?: TriggerProps;
}) {
  const [kind, setKind] = useState<"savings_deposit" | "savings_withdrawal">("savings_deposit");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [today, setToday] = useState("");
  const [accountId, setAccountId] = useState("");
  const deposit = kind === "savings_deposit";

  return (
    <FormDrawer
      trigger="Aportar o retirar"
      triggerProps={triggerProps}
      title={goal.name}
      submitLabel={deposit ? "Registrar aporte" : "Registrar retiro"}
      successMessage={deposit ? "Aporte registrado" : "Retiro registrado"}
      onOpen={() => {
        const now = todayInBuenosAires();
        setToday(now);
        setDate(now);
        setKind("savings_deposit");
        setAmount(
          goal.summary.pendingThisMonthCents > 0 ? centsToInput(goal.summary.pendingThisMonthCents) : "",
        );
        setAccountId(accounts.find((a) => a.id === defaultAccountId)?.id ?? accounts[0]?.id ?? "");
      }}
      onSubmit={() => {
        const amountCents = parseAmount(amount);
        if (amountCents === null || amountCents <= 0) return "Ingresá un monto válido.";
        if (!accountId) return "Elegí una cuenta.";
        return addGoalMovement(goal.id, { kind, amountCents, date, paymentMethodId: accountId });
      }}
    >
      <div role="radiogroup" aria-label="Tipo de movimiento" className="grid grid-cols-2 gap-2">
        {(
          [
            ["savings_deposit", "Aportar"],
            ["savings_withdrawal", "Retirar"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={kind === value}
            onClick={() => setKind(value)}
            className={cn(
              "h-11 rounded-lg border text-sm font-medium",
              kind === value && "border-primary bg-primary/5 ring-1 ring-primary",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <Field
        label="Monto"
        htmlFor="goal-move-amount"
        hint={
          deposit
            ? "No es un gasto: es plata que separás. Baja tu disponible del mes."
            : "La plata vuelve a tu cuenta y sube tu disponible del mes."
        }
      >
        <AmountInput id="goal-move-amount" value={amount} onChange={setAmount} />
      </Field>
      <Field label={deposit ? "De dónde sale" : "A dónde vuelve"} htmlFor="goal-move-account">
        <select
          id="goal-move-account"
          value={accountId}
          onChange={(event) => setAccountId(event.target.value)}
          className={inputClass}
        >
          {accounts.map((account) => (
            <option key={account.id} value={account.id}>
              {account.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Fecha" htmlFor="goal-move-date">
        <input
          id="goal-move-date"
          type="date"
          value={date}
          max={today}
          onChange={(event) => setDate(event.target.value)}
          className={inputClass}
        />
      </Field>
    </FormDrawer>
  );
}

export function ArchiveGoalButton({ goalId, archived }: { goalId: string; archived: boolean }) {
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      className="inline-flex min-h-11 items-center text-sm font-medium text-muted-foreground underline underline-offset-4"
      onClick={() =>
        startTransition(async () => {
          const result = await setGoalArchived(goalId, !archived);
          if (!result.ok) toast.error(result.error);
        })
      }
    >
      {archived ? "Reactivar" : "Archivar"}
    </button>
  );
}
