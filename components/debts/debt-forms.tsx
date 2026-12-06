"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { AmountInput } from "@/components/amount-input";
import { Field, FormDrawer, inputClass } from "@/components/form-drawer";
import type { Button } from "@/components/ui/button";
import { saveDebt, saveIncomeSettings, setDebtClosed } from "@/lib/actions/fixed";
import type { IncomeSource } from "@/lib/domain/income";
import { centsToInput, parseAmount } from "@/lib/domain/money";
import type { DebtView } from "@/lib/server/debts";
import { cn } from "@/lib/utils";

type TriggerProps = React.ComponentProps<typeof Button>;
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

export function DebtForm({
  debt,
  trigger,
  triggerProps,
}: {
  debt?: DebtView;
  trigger: React.ReactNode;
  triggerProps?: TriggerProps;
}) {
  const initial = () => {
    const plan = debt?.input.plan;
    return {
      kind: debt?.kind ?? ("loan" as DebtView["kind"]),
      counterparty: debt?.counterparty ?? "",
      total: debt?.input.totalCents ? centsToInput(debt.input.totalCents) : "",
      hasPlan: debt ? Boolean(plan) : false,
      installment: plan ? centsToInput(plan.installmentCents) : "",
      count: plan ? String(plan.installmentsCount) : "",
      next: debt?.summary.next ? String(debt.summary.next.number) : "",
      dueDay: plan?.dueDay ?? 10,
      notes: debt?.notes ?? "",
    };
  };
  const [form, setForm] = useState(initial);
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  const withPlan = form.kind === "loan" || form.hasPlan;

  return (
    <FormDrawer
      trigger={trigger}
      triggerProps={triggerProps}
      title={debt ? "Editar deuda" : "Nueva deuda o préstamo"}
      successMessage={debt ? "Deuda actualizada" : "Deuda creada"}
      onOpen={() => setForm(initial())}
      onSubmit={() => {
        const totalCents = form.total.trim() === "" ? null : parseAmount(form.total);
        if (form.kind === "personal" && (totalCents === null || totalCents <= 0)) {
          return "Ingresá el monto de la deuda.";
        }
        let plan = null;
        if (withPlan) {
          const installmentCents = parseAmount(form.installment);
          if (installmentCents === null || installmentCents <= 0) return "Ingresá el valor de la cuota.";
          if (!form.count || !form.next) return "Completá la cantidad de cuotas y la cuota actual.";
          plan = {
            installmentCents,
            installmentsCount: Number(form.count),
            nextNumber: Number(form.next),
            dueDay: form.dueDay,
          };
        }
        return saveDebt(debt?.id ?? null, {
          kind: form.kind,
          counterparty: form.counterparty,
          totalCents: form.kind === "personal" ? totalCents : null,
          plan,
          notes: form.notes.trim() || null,
        });
      }}
    >
      <div role="radiogroup" aria-label="Tipo" className="grid grid-cols-2 gap-2">
        {(
          [
            ["loan", "Préstamo en cuotas"],
            ["personal", "Le debo a una persona"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={form.kind === value}
            onClick={() => set("kind", value)}
            className={cn(
              "h-11 rounded-lg border px-2 text-sm font-medium",
              form.kind === value && "border-primary bg-primary/5 ring-1 ring-primary",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <Field label={form.kind === "loan" ? "Entidad" : "¿A quién?"} htmlFor="debt-who">
        <input
          id="debt-who"
          value={form.counterparty}
          maxLength={60}
          placeholder={form.kind === "loan" ? "Ej. Banco Nación" : "Ej. Juan"}
          onChange={(event) => set("counterparty", event.target.value)}
          className={inputClass}
        />
      </Field>
      {form.kind === "personal" ? (
        <>
          <Field label="Monto total" htmlFor="debt-total">
            <AmountInput id="debt-total" value={form.total} onChange={(v) => set("total", v)} />
          </Field>
          <label className="flex items-center gap-3 rounded-lg border p-3 text-sm font-medium">
            <input
              type="checkbox"
              checked={form.hasPlan}
              onChange={(event) => set("hasPlan", event.target.checked)}
              className="size-5 accent-primary"
            />
            Se la pago en cuotas
          </label>
        </>
      ) : null}
      {withPlan ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Valor de la cuota" htmlFor="debt-installment">
              <AmountInput
                id="debt-installment"
                value={form.installment}
                onChange={(v) => set("installment", v)}
              />
            </Field>
            <Field label="Vence el" htmlFor="debt-day">
              <select
                id="debt-day"
                value={form.dueDay}
                onChange={(event) => set("dueDay", Number(event.target.value))}
                className={inputClass}
              >
                {DAYS.map((day) => (
                  <option key={day} value={day}>
                    Día {day}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Cuota actual" htmlFor="debt-next" hint="La próxima que tenés que pagar.">
              <input
                id="debt-next"
                type="number"
                inputMode="numeric"
                min={1}
                value={form.next}
                placeholder="5"
                onChange={(event) => set("next", event.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Cantidad de cuotas" htmlFor="debt-count">
              <input
                id="debt-count"
                type="number"
                inputMode="numeric"
                min={1}
                value={form.count}
                placeholder="12"
                onChange={(event) => set("count", event.target.value)}
                className={inputClass}
              />
            </Field>
          </div>
        </>
      ) : null}
      <Field label="Notas (opcional)" htmlFor="debt-notes">
        <input
          id="debt-notes"
          value={form.notes}
          maxLength={200}
          onChange={(event) => set("notes", event.target.value)}
          className={inputClass}
        />
      </Field>
    </FormDrawer>
  );
}

export function CloseDebtButton({ debtId, closed }: { debtId: string; closed: boolean }) {
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      className="inline-flex min-h-11 items-center text-sm font-medium text-muted-foreground underline underline-offset-4"
      onClick={() =>
        startTransition(async () => {
          const result = await setDebtClosed(debtId, !closed);
          if (!result.ok) toast.error(result.error);
        })
      }
    >
      {closed ? "Reabrir" : "Archivar"}
    </button>
  );
}

export function IncomeForm({
  sources,
  trigger,
  triggerProps,
}: {
  sources: IncomeSource[];
  trigger: React.ReactNode;
  triggerProps?: TriggerProps;
}) {
  const salary = sources.find((s) => s.kind === "salary");
  const aguinaldo = sources.find((s) => s.kind === "aguinaldo");
  const initial = () => ({
    salary: salary?.amountCents ? centsToInput(salary.amountCents) : "",
    payDay: salary?.payDay ?? 1,
    aguinaldo: aguinaldo?.amountCents ? centsToInput(aguinaldo.amountCents) : "",
  });
  const [form, setForm] = useState(initial);

  return (
    <FormDrawer
      trigger={trigger}
      triggerProps={triggerProps}
      title="Sueldo y aguinaldo"
      successMessage="Ingresos actualizados"
      onOpen={() => setForm(initial())}
      onSubmit={() => {
        const salaryCents = parseAmount(form.salary);
        if (salaryCents === null || salaryCents <= 0) return "Ingresá tu sueldo.";
        const aguinaldoCents = form.aguinaldo.trim() === "" ? null : parseAmount(form.aguinaldo);
        if (form.aguinaldo.trim() !== "" && aguinaldoCents === null) return "El aguinaldo no es un monto válido.";
        return saveIncomeSettings({ salaryCents, payDay: form.payDay, aguinaldoCents });
      }}
    >
      <Field label="Sueldo (lo que te depositan)" htmlFor="income-salary">
        <AmountInput
          id="income-salary"
          value={form.salary}
          onChange={(v) => setForm((f) => ({ ...f, salary: v }))}
        />
      </Field>
      <Field label="Día de cobro" htmlFor="income-day" hint="Si el día no existe en el mes, uso el último.">
        <select
          id="income-day"
          value={form.payDay}
          onChange={(event) => setForm((f) => ({ ...f, payDay: Number(event.target.value) }))}
          className={inputClass}
        >
          {DAYS.map((day) => (
            <option key={day} value={day}>
              Día {day}
            </option>
          ))}
        </select>
      </Field>
      <Field
        label="Aguinaldo estimado (junio y diciembre)"
        htmlFor="income-aguinaldo"
        hint="Si lo dejás vacío, uso el 50% del sueldo."
      >
        <AmountInput
          id="income-aguinaldo"
          value={form.aguinaldo}
          placeholder="50% del sueldo"
          onChange={(v) => setForm((f) => ({ ...f, aguinaldo: v }))}
        />
      </Field>
    </FormDrawer>
  );
}
