"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AmountInput } from "@/components/amount-input";
import { Field, FormDrawer, inputClass } from "@/components/form-drawer";
import type { Button } from "@/components/ui/button";
import { saveCard } from "@/lib/actions/cards";
import { setPaymentMethodArchived } from "@/lib/actions/settings";
import { centsToInput, parseAmount } from "@/lib/domain/money";
import type { CardInfo } from "@/lib/types";
import { cn } from "@/lib/utils";

export const CARD_COLORS: Record<string, string> = {
  slate: "bg-slate-600", blue: "bg-blue-600", indigo: "bg-indigo-600", violet: "bg-violet-600",
  rose: "bg-rose-600", orange: "bg-orange-500", amber: "bg-amber-500", emerald: "bg-emerald-600",
  teal: "bg-teal-600", sky: "bg-sky-500",
};

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

function DaySelect({
  id,
  value,
  onChange,
  optional,
}: {
  id: string;
  value: number | null;
  onChange: (value: number | null) => void;
  optional?: boolean;
}) {
  return (
    <select
      id={id}
      value={value ?? ""}
      onChange={(event) => onChange(event.target.value === "" ? null : Number(event.target.value))}
      className={inputClass}
    >
      {optional ? <option value="">El vencimiento</option> : null}
      {DAYS.map((day) => (
        <option key={day} value={day}>
          Día {day}
        </option>
      ))}
    </select>
  );
}

export function CardForm({
  card,
  trigger,
  triggerProps,
}: {
  card?: CardInfo;
  trigger: React.ReactNode;
  triggerProps?: React.ComponentProps<typeof Button>;
}) {
  const router = useRouter();
  const initial = () => ({
    name: card?.name ?? "",
    holderType: card?.holderType ?? ("own" as CardInfo["holderType"]),
    holderName: card?.holderName ?? "",
    closingDay: card?.closingDay ?? 25,
    dueDay: card?.dueDay ?? 5,
    agreedPaymentDay: card?.agreedPaymentDay ?? null,
    limit: card?.limitCents ? centsToInput(card.limitCents) : "",
    color: card?.color ?? "blue",
  });
  const [form, setForm] = useState(initial);
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  return (
    <FormDrawer
      trigger={trigger}
      triggerProps={triggerProps}
      title={card ? "Editar tarjeta" : "Nueva tarjeta"}
      successMessage={card ? "Tarjeta actualizada" : "Tarjeta creada"}
      onOpen={() => setForm(initial())}
      onSubmit={() => {
        const limitCents = form.limit.trim() === "" ? null : parseAmount(form.limit);
        if (form.limit.trim() !== "" && limitCents === null) return "El límite no es un monto válido.";
        return saveCard(card?.id ?? null, {
          name: form.name,
          holderType: form.holderType,
          holderName: form.holderType === "third_party" ? form.holderName : null,
          closingDay: form.closingDay,
          dueDay: form.dueDay,
          agreedPaymentDay: form.agreedPaymentDay,
          limitCents,
          color: form.color,
        });
      }}
    >
      <Field label="Nombre" htmlFor="card-name">
        <input
          id="card-name"
          value={form.name}
          maxLength={40}
          placeholder="Ej. Visa Galicia"
          onChange={(event) => set("name", event.target.value)}
          className={inputClass}
        />
      </Field>

      <div role="radiogroup" aria-label="Titular" className="grid grid-cols-2 gap-2">
        {(
          [
            ["own", "Es mía"],
            ["third_party", "Es de otra persona"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={form.holderType === value}
            onClick={() => set("holderType", value)}
            className={cn(
              "h-11 rounded-lg border px-3 text-sm font-medium",
              form.holderType === value && "border-primary bg-primary/5 ring-1 ring-primary",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {form.holderType === "third_party" ? (
        <Field
          label="¿De quién es?"
          htmlFor="card-holder"
          hint="Lo que vence en cada resumen es lo que le tenés que devolver."
        >
          <input
            id="card-holder"
            value={form.holderName}
            maxLength={40}
            placeholder="Ej. Papá"
            onChange={(event) => set("holderName", event.target.value)}
            className={inputClass}
          />
        </Field>
      ) : null}

      <div className="grid grid-cols-2 gap-3">
        <Field label="Cierra el" htmlFor="card-closing">
          <DaySelect id="card-closing" value={form.closingDay} onChange={(v) => set("closingDay", v ?? 25)} />
        </Field>
        <Field label="Vence el" htmlFor="card-due">
          <DaySelect id="card-due" value={form.dueDay} onChange={(v) => set("dueDay", v ?? 5)} />
        </Field>
      </div>
      <p className="-mt-2 text-xs text-muted-foreground">
        Si el día no existe en un mes (31 en febrero), se usa el último día. Las fechas reales de
        cada resumen las podés corregir después.
      </p>

      {form.holderType === "third_party" ? (
        <Field
          label="¿Qué día le pagás?"
          htmlFor="card-agreed"
          hint="Si acordaron una fecha distinta del vencimiento."
        >
          <DaySelect
            id="card-agreed"
            optional
            value={form.agreedPaymentDay}
            onChange={(v) => set("agreedPaymentDay", v)}
          />
        </Field>
      ) : (
        <Field label="Límite (opcional)" htmlFor="card-limit">
          <AmountInput id="card-limit" value={form.limit} onChange={(v) => set("limit", v)} />
        </Field>
      )}

      <fieldset>
        <legend className="mb-2 text-sm font-medium">Color</legend>
        <div className="flex flex-wrap gap-2">
          {Object.entries(CARD_COLORS).map(([color, swatch]) => (
            <button
              key={color}
              type="button"
              aria-label={color}
              aria-pressed={form.color === color}
              onClick={() => set("color", color)}
              className={cn(
                "size-8 rounded-full",
                swatch,
                form.color === color && "ring-2 ring-primary ring-offset-2 ring-offset-popover",
              )}
            />
          ))}
        </div>
      </fieldset>

      {card ? (
        <button
          type="button"
          className="inline-flex min-h-11 items-center self-start text-sm font-medium text-muted-foreground underline underline-offset-4"
          onClick={async () => {
            await setPaymentMethodArchived(card.paymentMethodId, !card.archived);
            router.push("/tarjetas");
          }}
        >
          {card.archived ? "Restaurar tarjeta" : "Archivar tarjeta (no se borran sus datos)"}
        </button>
      ) : null}
    </FormDrawer>
  );
}
