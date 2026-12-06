"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { AmountInput } from "@/components/amount-input";
import { Field, FormDrawer, inputClass } from "@/components/form-drawer";
import type { Button } from "@/components/ui/button";
import { adjustRent, saveBill, setBillActive, setOccurrenceSkipped } from "@/lib/actions/fixed";
import { adjustmentPercent, nextAdjustmentDate, type BillFrequency } from "@/lib/domain/bills";
import { monthOf, todayInBuenosAires } from "@/lib/domain/dates";
import { centsToInput, parseAmount } from "@/lib/domain/money";
import type { BillView } from "@/lib/server/bills";
import type { Category, PaymentMethod } from "@/lib/types";

type TriggerProps = React.ComponentProps<typeof Button>;

const FREQUENCIES: Array<[BillFrequency, string]> = [
  ["monthly", "Todos los meses"],
  ["bimonthly", "Cada dos meses"],
  ["yearly", "Una vez por año"],
];

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

export function BillForm({
  bill,
  preset,
  categories,
  methods,
  trigger,
  triggerProps,
}: {
  bill?: BillView;
  /** Valores sugeridos al crear (onboarding): nombre, categoría y si es alquiler. */
  preset?: { name: string; categoryName: string; rent?: boolean };
  categories: Category[];
  methods: PaymentMethod[];
  trigger: React.ReactNode;
  triggerProps?: TriggerProps;
}) {
  const initial = () => {
    const presetCategory = preset
      ? categories.find((c) => c.name === preset.categoryName)?.id
      : undefined;
    return {
      name: bill?.name ?? preset?.name ?? "",
      categoryId: bill?.categoryId ?? presetCategory ?? "",
      amount: bill ? centsToInput(bill.estimatedCents) : "",
      dueDay: bill?.dueDay ?? 10,
      frequency: bill?.frequency ?? ("monthly" as BillFrequency),
      anchorMonth: bill?.anchorMonth ?? "",
      paymentMethodId: bill?.paymentMethodId ?? "",
      isRent: Boolean(bill?.rent ?? preset?.rent),
      startDate: bill?.rent?.startDate ?? "",
      durationMonths: String(bill?.rent?.durationMonths ?? 24),
      adjustEveryMonths: String(bill?.rent?.adjustEveryMonths ?? 3),
      indexName: bill?.rent?.indexName ?? "ICL",
      nextAdjustment: bill?.rent?.nextAdjustmentDate ?? "",
    };
  };
  const [form, setForm] = useState(initial);
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  return (
    <FormDrawer
      trigger={trigger}
      triggerProps={triggerProps}
      title={bill ? "Editar gasto fijo" : "Nuevo gasto fijo"}
      successMessage={bill ? "Gasto fijo actualizado" : "Gasto fijo creado"}
      onOpen={() => {
        const next = initial();
        if (!next.anchorMonth) next.anchorMonth = monthOf(todayInBuenosAires());
        setForm(next);
      }}
      onSubmit={() => {
        const estimatedCents = parseAmount(form.amount);
        if (estimatedCents === null || estimatedCents <= 0) return "Ingresá el monto estimado.";
        if (!form.categoryId) return "Elegí una categoría.";
        if (form.isRent && !form.startDate) return "Poné la fecha de inicio del contrato.";
        const every = Number(form.adjustEveryMonths);
        return saveBill(bill?.id ?? null, {
          name: form.name,
          categoryId: form.categoryId,
          estimatedCents,
          dueDay: form.dueDay,
          frequency: form.frequency,
          anchorMonth: form.anchorMonth,
          paymentMethodId: form.paymentMethodId || null,
          rent: form.isRent
            ? {
                startDate: form.startDate,
                durationMonths: Number(form.durationMonths),
                adjustEveryMonths: every,
                indexName: form.indexName.trim() || null,
                nextAdjustmentDate:
                  form.nextAdjustment ||
                  (every > 0 ? nextAdjustmentDate(form.startDate, every, todayInBuenosAires()) : null),
              }
            : null,
        });
      }}
    >
      <Field label="Nombre" htmlFor="bill-name">
        <input
          id="bill-name"
          value={form.name}
          maxLength={60}
          placeholder="Ej. Expensas"
          onChange={(event) => set("name", event.target.value)}
          className={inputClass}
        />
      </Field>
      <Field label="Categoría" htmlFor="bill-category">
        <select
          id="bill-category"
          value={form.categoryId}
          onChange={(event) => set("categoryId", event.target.value)}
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
      <div className="grid grid-cols-2 gap-3">
        <Field label="Monto estimado" htmlFor="bill-amount">
          <AmountInput id="bill-amount" value={form.amount} onChange={(v) => set("amount", v)} />
        </Field>
        <Field label="Vence el" htmlFor="bill-day">
          <select
            id="bill-day"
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
        <Field label="Frecuencia" htmlFor="bill-frequency">
          <select
            id="bill-frequency"
            value={form.frequency}
            onChange={(event) => set("frequency", event.target.value as BillFrequency)}
            className={inputClass}
          >
            {FREQUENCIES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Primer vencimiento" htmlFor="bill-anchor">
          <input
            id="bill-anchor"
            type="month"
            value={form.anchorMonth}
            onChange={(event) => set("anchorMonth", event.target.value)}
            className={inputClass}
          />
        </Field>
      </div>
      <Field
        label="Medio de pago habitual"
        htmlFor="bill-method"
        hint="Si es una tarjeta (débito automático), el gasto va al resumen que corresponda."
      >
        <select
          id="bill-method"
          value={form.paymentMethodId}
          onChange={(event) => set("paymentMethodId", event.target.value)}
          className={inputClass}
        >
          <option value="">Sin definir</option>
          {methods.map((method) => (
            <option key={method.id} value={method.id}>
              {method.name}
            </option>
          ))}
        </select>
      </Field>

      <label className="flex items-center gap-3 rounded-lg border p-3 text-sm font-medium">
        <input
          type="checkbox"
          checked={form.isRent}
          onChange={(event) => set("isRent", event.target.checked)}
          className="size-5 accent-primary"
        />
        Es un alquiler con contrato
      </label>

      {form.isRent ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Inicio del contrato" htmlFor="rent-start">
              <input
                id="rent-start"
                type="date"
                value={form.startDate}
                onChange={(event) => set("startDate", event.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Duración (meses)" htmlFor="rent-duration">
              <input
                id="rent-duration"
                type="number"
                inputMode="numeric"
                min={1}
                value={form.durationMonths}
                onChange={(event) => set("durationMonths", event.target.value)}
                className={inputClass}
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Ajusta cada (meses)" htmlFor="rent-every">
              <input
                id="rent-every"
                type="number"
                inputMode="numeric"
                min={1}
                value={form.adjustEveryMonths}
                onChange={(event) => set("adjustEveryMonths", event.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Índice" htmlFor="rent-index">
              <input
                id="rent-index"
                value={form.indexName}
                maxLength={40}
                placeholder="ICL, IPC…"
                onChange={(event) => set("indexName", event.target.value)}
                className={inputClass}
              />
            </Field>
          </div>
          <Field
            label="Próximo ajuste"
            htmlFor="rent-next"
            hint="Si lo dejás vacío, lo calculo desde el inicio del contrato."
          >
            <input
              id="rent-next"
              type="date"
              value={form.nextAdjustment}
              onChange={(event) => set("nextAdjustment", event.target.value)}
              className={inputClass}
            />
          </Field>
        </>
      ) : null}

      {bill ? (
        <button
          type="button"
          className="inline-flex min-h-11 items-center self-start text-sm font-medium text-muted-foreground underline underline-offset-4"
          onClick={async () => {
            const result = await setBillActive(bill.id, !bill.active);
            if (result.ok) toast(bill.active ? "Gasto fijo dado de baja" : "Gasto fijo reactivado");
            else toast.error(result.error);
          }}
        >
          {bill.active ? "Dar de baja (deja de generar vencimientos)" : "Reactivar"}
        </button>
      ) : null}
    </FormDrawer>
  );
}

export function RentAdjustForm({ bill }: { bill: BillView }) {
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const newCents = parseAmount(amount);
  const percent =
    newCents !== null && newCents > 0 ? adjustmentPercent(bill.estimatedCents, newCents) : null;

  return (
    <FormDrawer
      trigger="Registrar ajuste"
      triggerProps={{ variant: "outline", className: "h-10" }}
      title="Ajuste del alquiler"
      successMessage="Ajuste registrado"
      onOpen={() => {
        setAmount("");
        setDate(bill.rent?.nextAdjustmentDate ?? todayInBuenosAires());
      }}
      onSubmit={() => {
        if (newCents === null || newCents <= 0) return "Ingresá el monto nuevo.";
        return adjustRent(bill.id, { newCents, effectiveDate: date });
      }}
    >
      <Field
        label="Monto nuevo"
        htmlFor="rent-new"
        hint={
          percent === null
            ? `Hoy pagás ${centsToInput(bill.estimatedCents)}.`
            : `Aumento del ${percent.toLocaleString("es-AR")}%.`
        }
      >
        <AmountInput id="rent-new" value={amount} onChange={setAmount} />
      </Field>
      <Field label="Rige desde" htmlFor="rent-effective">
        <input
          id="rent-effective"
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          className={inputClass}
        />
      </Field>
    </FormDrawer>
  );
}

export function SkipButton({ occurrenceId, skipped }: { occurrenceId: string; skipped: boolean }) {
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      className="inline-flex min-h-11 items-center text-sm font-medium text-muted-foreground underline underline-offset-4"
      onClick={() =>
        startTransition(async () => {
          const result = await setOccurrenceSkipped(occurrenceId, !skipped);
          if (!result.ok) toast.error(result.error);
        })
      }
    >
      {skipped ? "Volver a pendiente" : "Este mes no lo pago"}
    </button>
  );
}
