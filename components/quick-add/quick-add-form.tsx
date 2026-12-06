"use client";

import { use, useEffect, useMemo, useState } from "react";
import { CalendarDays, Delete, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { CategoryIcon } from "@/components/category-icon";
import { Button } from "@/components/ui/button";
import {
  createTransaction,
  deleteTransaction,
  updateTransaction,
} from "@/lib/actions/transactions";
import { addDaysISO, formatShortDate, parseISODate, todayInBuenosAires } from "@/lib/domain/dates";
import {
  applyAmountKey,
  centsToInput,
  formatAmountTyping,
  formatMoneyCompact,
  parseAmount,
} from "@/lib/domain/money";
import { installmentAmounts, planPurchase } from "@/lib/domain/installments";
import { frequentExpenses, rankByUse, suggestDescriptions } from "@/lib/domain/quick-add";
import { resolveStatement } from "@/lib/domain/statements";
import type { AppData } from "@/lib/queries/app-data";
import type { Movement } from "@/lib/types";
import type { QuickAddPrefill } from "./quick-add-provider";
import { cn } from "@/lib/utils";
import type { TransactionInput } from "@/lib/validation/schemas";

type Kind = "expense" | "income";

const INSTALLMENT_OPTIONS = [1, 3, 6, 12];

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ",", "0", "backspace"] as const;

const chip = (active: boolean) =>
  cn(
    "flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-medium whitespace-nowrap transition-colors",
    active
      ? "border-primary bg-primary text-primary-foreground"
      : "border-border bg-background text-foreground active:bg-muted",
  );

const shortDate = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short" });

export function QuickAddForm({
  dataPromise,
  editing,
  prefill,
  onClose,
}: {
  dataPromise: Promise<AppData>;
  editing: Movement | null;
  prefill?: QuickAddPrefill | null;
  onClose: () => void;
}) {
  const data = use(dataPromise);
  const today = todayInBuenosAires();
  const yesterday = addDaysISO(today, -1);

  const initialKind: Kind = editing?.kind === "income" ? "income" : "expense";
  const [kind, setKind] = useState<Kind>(initialKind);

  const activeMethods = useMemo(
    () =>
      data.paymentMethods.filter(
        (m) =>
          // Un ingreso no entra por una tarjeta de crédito.
          (!m.archived && (kind === "expense" || m.type !== "credit_card")) ||
          m.id === editing?.paymentMethodId,
      ),
    [data.paymentMethods, editing, kind],
  );
  const [raw, setRaw] = useState(
    editing ? centsToInput(editing.amountCents) : prefill?.amountCents ? centsToInput(prefill.amountCents) : "",
  );
  const [categoryId, setCategoryId] = useState<string | null>(editing?.categoryId ?? null);
  const [methodId, setMethodId] = useState<string | null>(() => {
    if (editing) return editing.paymentMethodId;
    // Si el comprobante vino de una app que coincide con un medio de pago, ese queda elegido.
    const hint = prefill?.methodHint?.toLowerCase().replace(/^banco /, "");
    const hinted = hint ? activeMethods.find((m) => m.name.toLowerCase().includes(hint)) : null;
    if (hinted) return hinted.id;
    const last = activeMethods.find((m) => m.id === data.lastPaymentMethodId);
    return (last ?? activeMethods[0])?.id ?? null;
  });
  const [date, setDate] = useState(editing?.date ?? prefill?.date ?? today);
  const [description, setDescription] = useState(editing?.description ?? prefill?.description ?? "");
  const [descriptionFocused, setDescriptionFocused] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [installmentCount, setInstallmentCount] = useState(editing?.installmentsCount ?? 1);
  const [customCount, setCustomCount] = useState(
    editing?.installmentsCount != null && !INSTALLMENT_OPTIONS.includes(editing.installmentsCount),
  );
  const [installmentMode, setInstallmentMode] = useState<"total" | "installment">("total");
  const [missingCategory, setMissingCategory] = useState(false);

  const categories = useMemo(
    () =>
      rankByUse(
        data.categories.filter((c) => c.kind === kind && (!c.archived || c.id === categoryId)),
        data.recent,
      ),
    [data.categories, data.recent, kind, categoryId],
  );
  // El último medio usado va primero, así queda a mano sin scrollear.
  const methods = useMemo(() => {
    const first = activeMethods.find((m) => m.id === data.lastPaymentMethodId);
    return first ? [first, ...activeMethods.filter((m) => m !== first)] : activeMethods;
  }, [activeMethods, data.lastPaymentMethodId]);
  const frequents = useMemo(() => {
    if (editing || kind !== "expense") return [];
    const valid = new Set(data.categories.filter((c) => !c.archived).map((c) => c.id));
    return frequentExpenses(data.recent).filter((f) => valid.has(f.categoryId));
  }, [data.categories, data.recent, editing, kind]);
  const suggestions = useMemo(
    () => (descriptionFocused ? suggestDescriptions(data.recent, description, kind) : []),
    [data.recent, description, descriptionFocused, kind],
  );

  const amountCents = parseAmount(raw);
  const canSave = amountCents !== null && amountCents > 0;

  // Tarjeta de crédito seleccionada (solo para gastos): habilita las cuotas.
  const card =
    kind === "expense" ? (data.cards.find((c) => c.paymentMethodId === methodId) ?? null) : null;
  const count = Math.min(60, Math.max(1, installmentCount || 1));
  const mode = count > 1 ? installmentMode : "total";
  const installmentHint = useMemo(() => {
    if (!card) return null;
    const cents = amountCents !== null && amountCents > 0 ? amountCents : null;
    const amounts = installmentAmounts(
      mode === "installment"
        ? { mode, installmentCents: cents ?? 1, count }
        : { mode, totalCents: cents ?? count, count },
    );
    const plan = planPurchase(card, card.statements, date, amounts);
    const first = plan[0];
    if (!first) return null;
    const due = formatShortDate(resolveStatement(card, card.statements, first.period).dueDate);
    if (count === 1) return `Vence el ${due}`;
    const each = cents === null ? "" : ` de ${formatMoneyCompact(amounts[1] ?? first.amountCents)}`;
    const total =
      cents !== null && mode === "installment" ? ` · total ${formatMoneyCompact(cents * count)}` : "";
    return `${count} cuotas${each}${total} · la 1ª vence el ${due}`;
  }, [card, amountCents, mode, count, date]);

  function pressKey(key: string) {
    setRaw((current) => applyAmountKey(current, key));
  }

  function switchKind(next: Kind) {
    if (next === kind) return;
    setKind(next);
    setCategoryId(null);
    setMissingCategory(false);
    if (next === "income" && data.cards.some((c) => c.paymentMethodId === methodId)) {
      setMethodId(data.paymentMethods.find((m) => !m.archived && m.type !== "credit_card")?.id ?? null);
    }
  }

  function categoryName(id: string | null) {
    return data.categories.find((c) => c.id === id)?.name;
  }

  /** Guardado optimista: cerramos al toque y avisamos; si falla, lo decimos. */
  function saveNew(input: TransactionInput) {
    onClose();
    const pending = createTransaction(input);
    const label = input.kind === "income" ? "Ingreso guardado" : "Gasto guardado";
    const cuotas = input.installments?.count ?? 1;
    const shownCents =
      input.installments?.mode === "installment" ? input.amountCents * cuotas : input.amountCents;
    const detail = [
      formatMoneyCompact(shownCents),
      cuotas > 1 ? `${cuotas} cuotas` : null,
      categoryName(input.categoryId),
    ]
      .filter(Boolean)
      .join(" · ");
    const toastId = toast.success(label, {
      description: detail,
      duration: 6000,
      action: {
        label: "Deshacer",
        onClick: async () => {
          const result = await pending;
          if (!result.ok) return;
          const undone = await deleteTransaction(result.id);
          if (undone.ok) toast("Listo, lo deshice.");
          else toast.error(undone.error);
        },
      },
    });
    pending.then((result) => {
      if (!result.ok) {
        toast.dismiss(toastId);
        toast.error(result.error, { description: `No se guardó: ${detail}` });
      } else if (result.budget) {
        const name = categoryName(input.categoryId) ?? "esta categoría";
        const message =
          result.budget.level === "over"
            ? `Te pasaste del presupuesto de ${name}`
            : `Ya usaste el ${result.budget.percent}% del presupuesto de ${name}`;
        toast.warning(message, {
          description:
            result.budget.level === "over" ? `Vas por el ${result.budget.percent}% este mes.` : undefined,
          duration: 8000,
        });
      }
    });
  }

  function submit() {
    if (!canSave || amountCents === null) return;
    if (kind === "expense" && !categoryId) {
      setMissingCategory(true);
      return;
    }
    const input: TransactionInput = {
      kind,
      amountCents,
      date,
      categoryId,
      paymentMethodId: methodId,
      description: description.trim() === "" ? null : description,
      installments: card ? { count, mode } : undefined,
    };
    if (!editing) {
      saveNew(input);
      return;
    }
    onClose();
    updateTransaction(editing.id, input).then((result) => {
      if (result.ok) toast.success("Cambios guardados");
      else toast.error(result.error);
    });
  }

  function remove() {
    if (!editing) return;
    onClose();
    deleteTransaction(editing.id).then((result) => {
      if (result.ok) toast("Movimiento borrado");
      else toast.error(result.error);
    });
  }

  // Teclado físico (desktop): dígitos, coma/punto, borrar y Enter.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (/^\d$/.test(event.key)) pressKey(event.key);
      else if (event.key === "," || event.key === ".") pressKey(",");
      else if (event.key === "Backspace") pressKey("backspace");
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const isCustomDate = date !== today && date !== yesterday;

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 px-4 pt-3">
        <div role="radiogroup" aria-label="Tipo de movimiento" className="flex rounded-full bg-muted p-1">
          {(["expense", "income"] as const).map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={kind === option}
              onClick={() => switchKind(option)}
              className={cn(
                "h-8 rounded-full px-4 text-sm font-medium transition-colors",
                kind === option ? "bg-background shadow-sm" : "text-muted-foreground",
              )}
            >
              {option === "expense" ? "Gasto" : "Ingreso"}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          {editing ? (
            confirmingDelete ? (
              <Button type="button" variant="destructive" className="h-9" onClick={remove}>
                {(editing.installmentsCount ?? 1) > 1
                  ? `Sí, borrar las ${editing.installmentsCount} cuotas`
                  : "Sí, borrar"}
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="icon-lg"
                aria-label="Borrar movimiento"
                onClick={() => setConfirmingDelete(true)}
              >
                <Trash2 className="size-5" aria-hidden />
              </Button>
            )
          ) : null}
          <Button type="button" variant="ghost" size="icon-lg" aria-label="Cerrar" onClick={onClose}>
            <X className="size-5" aria-hidden />
          </Button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto py-2.5">
        <output
          aria-live="polite"
          aria-label="Monto"
          className={cn(
            "block shrink-0 px-4 text-center text-4xl font-semibold tracking-tight tabular-nums",
            raw === "" && "text-muted-foreground/50",
          )}
        >
          <span className="mr-1 text-2xl font-medium text-muted-foreground">$</span>
          {raw === "" ? "0" : formatAmountTyping(raw)}
        </output>

        {frequents.length > 0 && raw === "" ? (
          <div className="flex shrink-0 gap-2 overflow-x-auto px-4 [scrollbar-width:none]" aria-label="Frecuentes">
            {frequents.map((frequent) => (
              <button
                key={frequent.key}
                type="button"
                className={chip(false)}
                onClick={() =>
                  saveNew({
                    kind: "expense",
                    amountCents: frequent.amountCents,
                    date,
                    categoryId: frequent.categoryId,
                    paymentMethodId:
                      activeMethods.find((m) => m.id === frequent.paymentMethodId)?.id ?? methodId,
                    description: frequent.description,
                  })
                }
              >
                {frequent.description}
                <span className="text-muted-foreground">
                  {formatMoneyCompact(frequent.amountCents)}
                </span>
              </button>
            ))}
          </div>
        ) : null}

        <div
          role="radiogroup"
          aria-label="Categoría"
          aria-invalid={missingCategory}
          className={cn(
            "grid max-h-[10.25rem] shrink-0 grid-cols-5 gap-x-1 gap-y-2 overflow-y-auto px-3",
            missingCategory && "rounded-lg outline-2 outline-destructive",
          )}
        >
          {categories.map((category) => {
            const selected = category.id === categoryId;
            return (
              <button
                key={category.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => {
                  setCategoryId(selected && kind === "income" ? null : category.id);
                  setMissingCategory(false);
                }}
                className="flex flex-col items-center gap-1 rounded-lg py-1"
              >
                <CategoryIcon
                  icon={category.icon}
                  color={category.color}
                  className={cn(
                    "size-11 transition-shadow",
                    selected && "ring-2 ring-primary ring-offset-2 ring-offset-popover",
                  )}
                />
                <span
                  className={cn(
                    "line-clamp-1 w-full text-center text-[0.7rem] leading-tight break-all",
                    selected ? "font-semibold" : "text-muted-foreground",
                  )}
                >
                  {category.name}
                </span>
              </button>
            );
          })}
        </div>
        {missingCategory ? (
          <p role="alert" className="-mt-2 px-4 text-sm text-destructive">
            Elegí una categoría.
          </p>
        ) : null}

        <div className="flex shrink-0 items-center gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
          <button type="button" className={chip(date === today)} onClick={() => setDate(today)}>
            Hoy
          </button>
          <button
            type="button"
            className={chip(date === yesterday)}
            onClick={() => setDate(yesterday)}
          >
            Ayer
          </button>
          <label className={cn(chip(isCustomDate), "relative")}>
            <CalendarDays className="size-4" aria-hidden />
            {isCustomDate ? shortDate.format(parseISODate(date)) : null}
            <span className="sr-only">Elegir otra fecha</span>
            <input
              type="date"
              value={date}
              max={today}
              onChange={(event) => event.target.value && setDate(event.target.value)}
              className="absolute inset-0 size-full cursor-pointer opacity-0"
            />
          </label>
          {methods.length > 0 ? (
            <>
              <span className="h-5 w-px shrink-0 bg-border" aria-hidden />
              <div role="radiogroup" aria-label="Medio de pago" className="flex gap-2">
                {methods.map((method) => (
                  <button
                    key={method.id}
                    type="button"
                    role="radio"
                    aria-checked={method.id === methodId}
                    className={chip(method.id === methodId)}
                    onClick={() => setMethodId(method.id)}
                  >
                    {method.name}
                  </button>
                ))}
              </div>
            </>
          ) : null}
        </div>

        {card ? (
          <div className="flex shrink-0 flex-col gap-1.5 px-4">
            <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none]">
              <div role="radiogroup" aria-label="Cuotas" className="flex gap-2">
                {INSTALLMENT_OPTIONS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    role="radio"
                    aria-checked={!customCount && count === option}
                    className={chip(!customCount && count === option)}
                    onClick={() => {
                      setCustomCount(false);
                      setInstallmentCount(option);
                    }}
                  >
                    {option === 1 ? "1 pago" : `${option} cuotas`}
                  </button>
                ))}
                {customCount ? (
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={60}
                    aria-label="Cantidad de cuotas"
                    autoFocus
                    value={installmentCount || ""}
                    onChange={(event) => setInstallmentCount(Number(event.target.value))}
                    onFocus={() => setDescriptionFocused(true)}
                    onBlur={() => setDescriptionFocused(false)}
                    className="h-9 w-16 shrink-0 rounded-full border border-primary bg-background px-3 text-center text-base outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    role="radio"
                    aria-checked={false}
                    className={chip(false)}
                    onClick={() => setCustomCount(true)}
                  >
                    Otra
                  </button>
                )}
              </div>
              {count > 1 ? (
                <>
                  <span className="h-5 w-px shrink-0 bg-border" aria-hidden />
                  <button
                    type="button"
                    aria-pressed={mode === "installment"}
                    className={chip(mode === "installment")}
                    onClick={() =>
                      setInstallmentMode(mode === "installment" ? "total" : "installment")
                    }
                  >
                    Cargo el valor de la cuota
                  </button>
                </>
              ) : null}
            </div>
            {installmentHint ? (
              <p className="text-xs text-muted-foreground" aria-live="polite">
                {installmentHint}
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="shrink-0 px-4">
          <input
            type="text"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            onFocus={() => setDescriptionFocused(true)}
            onBlur={() => setDescriptionFocused(false)}
            placeholder="Descripción (opcional)"
            aria-label="Descripción"
            maxLength={140}
            autoComplete="off"
            enterKeyHint="done"
            className="h-9 w-full rounded-full border bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
        </div>

        {suggestions.length > 0 ? (
          <div className="flex shrink-0 gap-2 overflow-x-auto px-4 [scrollbar-width:none]" aria-label="Sugerencias">
            {suggestions.map((suggestion) => (
              <button
                key={suggestion.description}
                type="button"
                className={chip(false)}
                // onPointerDown: se dispara antes del blur del input.
                onPointerDown={(event) => {
                  event.preventDefault();
                  setDescription(suggestion.description);
                  if (suggestion.categoryId && categories.some((c) => c.id === suggestion.categoryId)) {
                    setCategoryId(suggestion.categoryId);
                    setMissingCategory(false);
                  }
                }}
              >
                {suggestion.description}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="shrink-0 border-t bg-muted/40 px-3 pt-2 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
        {/* Con el teclado del sistema abierto (descripción) escondemos el nuestro para ganar lugar. */}
        <div className={cn("grid grid-cols-3 gap-1.5", descriptionFocused && "hidden")}>
          {KEYS.map((key) => (
            <button
              key={key}
              type="button"
              aria-label={key === "backspace" ? "Borrar" : key === "," ? "Coma" : key}
              onClick={() => pressKey(key)}
              className="flex h-11 touch-manipulation items-center justify-center rounded-xl bg-background text-2xl font-medium shadow-xs select-none active:bg-muted"
            >
              {key === "backspace" ? <Delete className="size-6" aria-hidden /> : key}
            </button>
          ))}
        </div>
        <Button type="submit" disabled={!canSave} className="mt-2 h-12 w-full text-lg">
          {editing ? "Guardar cambios" : kind === "income" ? "Guardar ingreso" : "Guardar gasto"}
        </Button>
      </div>
    </form>
  );
}
