"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AmountInput } from "@/components/amount-input";
import { Field, FormDrawer, inputClass } from "@/components/form-drawer";
import { Button } from "@/components/ui/button";
import {
  addOngoingInstallments,
  addStatementCharge,
  deleteStatementCharge,
  payStatement,
  updateStatementDates,
} from "@/lib/actions/cards";
import { deleteTransaction } from "@/lib/actions/transactions";
import { todayInBuenosAires } from "@/lib/domain/dates";
import { centsToInput, formatMoney, parseAmount } from "@/lib/domain/money";
import type { Category, PaymentMethod } from "@/lib/types";
import { cn } from "@/lib/utils";

type TriggerProps = React.ComponentProps<typeof Button>;

export const CHARGE_KINDS: Record<string, string> = {
  interest: "Intereses",
  tax: "Impuestos",
  stamp: "Sellos",
  fee: "Comisiones",
  other: "Otro",
};

export function PayStatementForm({
  statementId,
  outstandingCents,
  accounts,
  defaultAccountId,
  payeeName,
  triggerProps,
}: {
  statementId: string;
  outstandingCents: number;
  accounts: PaymentMethod[];
  defaultAccountId: string | null;
  /** Para tarjetas de terceros: "Papá". */
  payeeName: string | null;
  triggerProps?: TriggerProps;
}) {
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [accountId, setAccountId] = useState("");
  const [today, setToday] = useState("");
  const label = payeeName ? `Pagarle a ${payeeName}` : "Pagar";
  const amountCents = parseAmount(amount);
  const isPartial = amountCents !== null && amountCents < outstandingCents;

  return (
    <FormDrawer
      trigger={label}
      triggerProps={triggerProps}
      title={payeeName ? `Pagarle a ${payeeName}` : "Pagar resumen"}
      submitLabel="Registrar pago"
      successMessage="Pago registrado"
      onOpen={() => {
        setAmount(centsToInput(outstandingCents));
        const now = todayInBuenosAires();
        setToday(now);
        setDate(now);
        setAccountId(
          accounts.find((a) => a.id === defaultAccountId)?.id ??
            accounts.find((a) => a.type === "bank")?.id ??
            accounts[0]?.id ??
            "",
        );
      }}
      onSubmit={() => {
        if (amountCents === null || amountCents <= 0) return "Ingresá un monto válido.";
        if (!accountId) return "Elegí desde qué cuenta pagás.";
        return payStatement(statementId, { amountCents, date, paymentMethodId: accountId });
      }}
    >
      <Field
        label="Monto"
        htmlFor="pay-amount"
        hint={
          isPartial
            ? `Pago parcial: lo que falte (${formatMoney(outstandingCents - (amountCents ?? 0))}) pasa al resumen siguiente como saldo anterior.`
            : `Falta pagar ${formatMoney(outstandingCents)}.`
        }
      >
        <AmountInput id="pay-amount" value={amount} onChange={setAmount} />
      </Field>
      <Field label="Desde" htmlFor="pay-account">
        <select
          id="pay-account"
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
      <Field label="Fecha del pago" htmlFor="pay-date">
        <input
          id="pay-date"
          type="date"
          value={date}
          max={today}
          onChange={(event) => setDate(event.target.value)}
          className={inputClass}
        />
      </Field>
      <p className="text-xs text-muted-foreground">
        El pago no cuenta como un gasto nuevo: esas compras ya se contaron cuando las hiciste.
      </p>
    </FormDrawer>
  );
}

export function AddChargeForm({ statementId }: { statementId: string }) {
  const [kind, setKind] = useState("tax");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");

  return (
    <FormDrawer
      trigger="Agregar cargo"
      triggerProps={{ variant: "outline", className: "h-10" }}
      title="Otro cargo del resumen"
      successMessage="Cargo agregado"
      onOpen={() => {
        setKind("tax");
        setDescription("");
        setAmount("");
      }}
      onSubmit={() => {
        const amountCents = parseAmount(amount);
        if (amountCents === null || amountCents <= 0) return "Ingresá un monto válido.";
        return addStatementCharge(statementId, {
          kind: kind as "tax",
          description: description.trim() || null,
          amountCents,
        });
      }}
    >
      <div role="radiogroup" aria-label="Tipo de cargo" className="flex flex-wrap gap-2">
        {Object.entries(CHARGE_KINDS).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={kind === value}
            onClick={() => setKind(value)}
            className={cn(
              "h-9 rounded-full border px-3 text-sm font-medium",
              kind === value && "border-primary bg-primary text-primary-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <Field label="Monto" htmlFor="charge-amount">
        <AmountInput id="charge-amount" value={amount} onChange={setAmount} />
      </Field>
      <Field label="Detalle (opcional)" htmlFor="charge-description">
        <input
          id="charge-description"
          value={description}
          maxLength={80}
          placeholder="Ej. IVA, Imp. PAIS"
          onChange={(event) => setDescription(event.target.value)}
          className={inputClass}
        />
      </Field>
    </FormDrawer>
  );
}

export function EditDatesForm({
  cardId,
  statementId,
  closingDate,
  dueDate,
}: {
  cardId: string;
  statementId: string;
  closingDate: string;
  dueDate: string;
}) {
  const [closing, setClosing] = useState(closingDate);
  const [due, setDue] = useState(dueDate);

  return (
    <FormDrawer
      trigger="Editar fechas"
      triggerProps={{ variant: "outline", className: "h-10" }}
      title="Fechas reales del resumen"
      successMessage="Fechas actualizadas"
      onOpen={() => {
        setClosing(closingDate);
        setDue(dueDate);
      }}
      onSubmit={() => updateStatementDates(cardId, statementId, { closingDate: closing, dueDate: due })}
    >
      <Field label="Cierre" htmlFor="dates-closing">
        <input
          id="dates-closing"
          type="date"
          value={closing}
          onChange={(event) => setClosing(event.target.value)}
          className={inputClass}
        />
      </Field>
      <Field label="Vencimiento" htmlFor="dates-due">
        <input
          id="dates-due"
          type="date"
          value={due}
          onChange={(event) => setDue(event.target.value)}
          className={inputClass}
        />
      </Field>
      <p className="text-xs text-muted-foreground">
        Si cambiás el cierre, las compras que quedan de un lado o del otro se pasan solas al
        resumen que corresponde.
      </p>
    </FormDrawer>
  );
}

export function OngoingForm({ cardId, categories }: { cardId: string; categories: Category[] }) {
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [amount, setAmount] = useState("");
  const [nextNumber, setNextNumber] = useState("");
  const [totalCount, setTotalCount] = useState("");
  const remaining = Number(totalCount) - Number(nextNumber) + 1;

  return (
    <FormDrawer
      trigger="Agregar cuotas en curso"
      triggerProps={{ variant: "outline", className: "h-11 w-full" }}
      title="Cuotas en curso"
      successMessage="Cuotas agregadas"
      onOpen={() => {
        setDescription("");
        setCategoryId("");
        setAmount("");
        setNextNumber("");
        setTotalCount("");
      }}
      onSubmit={() => {
        const installmentCents = parseAmount(amount);
        if (installmentCents === null || installmentCents <= 0) return "Ingresá el valor de la cuota.";
        if (!categoryId) return "Elegí una categoría.";
        return addOngoingInstallments(cardId, {
          description,
          categoryId,
          installmentCents,
          nextNumber: Number(nextNumber),
          totalCount: Number(totalCount),
        });
      }}
    >
      <p className="text-sm text-muted-foreground">
        Para compras en cuotas que hiciste antes de usar la app. Se generan solo las cuotas que
        faltan, a partir del próximo resumen que vence.
      </p>
      <Field label="Descripción" htmlFor="ongoing-description">
        <input
          id="ongoing-description"
          value={description}
          maxLength={140}
          placeholder="Ej. Heladera"
          onChange={(event) => setDescription(event.target.value)}
          className={inputClass}
        />
      </Field>
      <Field label="Categoría" htmlFor="ongoing-category">
        <select
          id="ongoing-category"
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
      <Field label="Valor de cada cuota" htmlFor="ongoing-amount">
        <AmountInput id="ongoing-amount" value={amount} onChange={setAmount} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Próxima cuota a pagar" htmlFor="ongoing-next">
          <input
            id="ongoing-next"
            type="number"
            inputMode="numeric"
            min={1}
            max={60}
            value={nextNumber}
            placeholder="4"
            onChange={(event) => setNextNumber(event.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="de un total de" htmlFor="ongoing-total">
          <input
            id="ongoing-total"
            type="number"
            inputMode="numeric"
            min={1}
            max={60}
            value={totalCount}
            placeholder="12"
            onChange={(event) => setTotalCount(event.target.value)}
            className={inputClass}
          />
        </Field>
      </div>
      {nextNumber && totalCount && remaining > 0 ? (
        <p className="text-sm">
          Se van a generar <strong>{remaining}</strong> {remaining === 1 ? "cuota" : "cuotas"}.
        </p>
      ) : null}
    </FormDrawer>
  );
}

/** Botón de borrar con confirmación en dos toques. */
export function DeleteButton({
  kind,
  id,
  label,
  confirmLabel = "¿Borrar?",
}: {
  kind: "charge" | "transaction";
  id: string;
  label: string;
  confirmLabel?: string;
}) {
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  if (!confirming) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon-lg"
        aria-label={label}
        onClick={() => setConfirming(true)}
      >
        <Trash2 className="size-4 text-muted-foreground" aria-hidden />
      </Button>
    );
  }
  return (
    <Button
      type="button"
      variant="destructive"
      className="h-9"
      disabled={pending}
      onBlur={() => setConfirming(false)}
      onClick={() =>
        startTransition(async () => {
          const result =
            kind === "charge" ? await deleteStatementCharge(id) : await deleteTransaction(id);
          if (result.ok) toast("Borrado");
          else toast.error(result.error);
        })
      }
    >
      {confirmLabel}
    </Button>
  );
}
