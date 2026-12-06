"use client";

import { useState } from "react";
import { AmountInput } from "@/components/amount-input";
import { Field, FormDrawer, inputClass } from "@/components/form-drawer";
import type { Button } from "@/components/ui/button";
import { todayInBuenosAires } from "@/lib/domain/dates";
import { centsToInput, parseAmount } from "@/lib/domain/money";
import type { ActionResult, PaymentMethod } from "@/lib/types";

/** Formulario genérico de "pagar / cobrar": monto real, cuenta y fecha. */
export function PaymentForm({
  trigger,
  triggerProps,
  title,
  submitLabel = "Registrar pago",
  successMessage = "Pago registrado",
  amountLabel = "Monto real",
  methodLabel = "Con qué pagaste",
  defaultAmountCents,
  methods,
  defaultMethodId,
  hint,
  action,
}: {
  trigger: React.ReactNode;
  triggerProps?: React.ComponentProps<typeof Button>;
  title: string;
  submitLabel?: string;
  successMessage?: string;
  amountLabel?: string;
  methodLabel?: string;
  defaultAmountCents: number;
  methods: PaymentMethod[];
  defaultMethodId: string | null;
  hint?: string;
  action: (input: {
    amountCents: number;
    date: string;
    paymentMethodId: string;
  }) => Promise<ActionResult>;
}) {
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [today, setToday] = useState("");
  const [methodId, setMethodId] = useState("");

  return (
    <FormDrawer
      trigger={trigger}
      triggerProps={triggerProps}
      title={title}
      submitLabel={submitLabel}
      successMessage={successMessage}
      onOpen={() => {
        const now = todayInBuenosAires();
        setToday(now);
        setDate(now);
        setAmount(centsToInput(defaultAmountCents));
        setMethodId(methods.find((m) => m.id === defaultMethodId)?.id ?? methods[0]?.id ?? "");
      }}
      onSubmit={() => {
        const amountCents = parseAmount(amount);
        if (amountCents === null || amountCents <= 0) return "Ingresá un monto válido.";
        if (!methodId) return "Elegí un medio de pago.";
        return action({ amountCents, date, paymentMethodId: methodId });
      }}
    >
      <Field label={amountLabel} htmlFor="payment-amount" hint={hint}>
        <AmountInput id="payment-amount" value={amount} onChange={setAmount} />
      </Field>
      <Field label={methodLabel} htmlFor="payment-method">
        <select
          id="payment-method"
          value={methodId}
          onChange={(event) => setMethodId(event.target.value)}
          className={inputClass}
        >
          {methods.map((method) => (
            <option key={method.id} value={method.id}>
              {method.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Fecha" htmlFor="payment-date">
        <input
          id="payment-date"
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
