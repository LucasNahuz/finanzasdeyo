"use client";

import { useState, useTransition } from "react";
import { Archive, ArchiveRestore, Banknote, CreditCard, Landmark, Plus, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { savePaymentMethod, setPaymentMethodArchived } from "@/lib/actions/settings";
import { PAYMENT_METHOD_TYPE_LABELS, type PaymentMethod, type PaymentMethodType } from "@/lib/types";
import { cn } from "@/lib/utils";

const ICONS = { cash: Banknote, bank: Landmark, wallet: Wallet, credit_card: CreditCard };
const EDITABLE_TYPES = ["cash", "bank", "wallet"] as const;
type EditableType = (typeof EDITABLE_TYPES)[number];
type Draft = { id: string | null; name: string; type: EditableType };

export function PaymentMethodManager({ methods }: { methods: PaymentMethod[] }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function edit(next: Draft) {
    setDraft(next);
    setError(null);
    setOpen(true);
  }

  function save() {
    if (!draft) return;
    startTransition(async () => {
      const result = await savePaymentMethod(draft.id, draft);
      if (result.ok) {
        setOpen(false);
        toast.success(draft.id ? "Medio de pago actualizado" : "Medio de pago creado");
      } else {
        setError(result.error);
      }
    });
  }

  function toggleArchived(method: PaymentMethod) {
    startTransition(async () => {
      const result = await setPaymentMethodArchived(method.id, !method.archived);
      if (result.ok) {
        setOpen(false);
        toast(method.archived ? "Medio de pago restaurado" : "Medio de pago archivado");
      } else {
        toast.error(result.error);
      }
    });
  }

  const editingMethod = draft?.id ? methods.find((m) => m.id === draft.id) : undefined;

  return (
    <div className="flex flex-col gap-4">
      <ul className="divide-y overflow-hidden rounded-xl border">
        {methods.map((method) => {
          const Icon = ICONS[method.type];
          const isCard = method.type === "credit_card";
          return (
            <li key={method.id}>
              <button
                type="button"
                disabled={isCard}
                onClick={() =>
                  !isCard && edit({ id: method.id, name: method.name, type: method.type as EditableType })
                }
                className={cn(
                  "flex w-full items-center gap-3 px-3 py-3 text-left active:bg-muted",
                  method.archived && "opacity-50",
                )}
              >
                <span className="flex size-10 items-center justify-center rounded-full bg-muted">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{method.name}</span>
                  <span className="block text-sm text-muted-foreground">
                    {PAYMENT_METHOD_TYPE_LABELS[method.type as PaymentMethodType]}
                    {method.archived ? " · Archivado" : ""}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <Button
        variant="outline"
        className="h-12 text-base"
        onClick={() => edit({ id: null, name: "", type: "bank" })}
      >
        <Plus aria-hidden />
        Agregar medio de pago
      </Button>
      <p className="text-sm text-muted-foreground">
        Las tarjetas de crédito se van a agregar desde la pantalla Tarjetas, con sus días de cierre
        y vencimiento.
      </p>

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent className="mx-auto max-w-xl">
          {draft ? (
            <form
              className="flex flex-col gap-4 p-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]"
              onSubmit={(event) => {
                event.preventDefault();
                save();
              }}
            >
              <DrawerTitle>{draft.id ? "Editar medio de pago" : "Nuevo medio de pago"}</DrawerTitle>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="method-name">Nombre</Label>
                <Input
                  id="method-name"
                  value={draft.name}
                  maxLength={40}
                  placeholder="Ej. Mercado Pago"
                  onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                  className="h-11 text-base"
                />
              </div>
              <div role="radiogroup" aria-label="Tipo" className="flex flex-col gap-2">
                {EDITABLE_TYPES.map((type) => {
                  const Icon = ICONS[type];
                  return (
                    <button
                      key={type}
                      type="button"
                      role="radio"
                      aria-checked={draft.type === type}
                      onClick={() => setDraft({ ...draft, type })}
                      className={cn(
                        "flex h-12 items-center gap-3 rounded-lg border px-3 text-left font-medium",
                        draft.type === type && "border-primary bg-primary/5 ring-1 ring-primary",
                      )}
                    >
                      <Icon className="size-5" aria-hidden />
                      {PAYMENT_METHOD_TYPE_LABELS[type]}
                    </button>
                  );
                })}
              </div>
              {error ? (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              ) : null}
              <div className="flex gap-2">
                {editingMethod ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-12"
                    disabled={pending}
                    onClick={() => toggleArchived(editingMethod)}
                  >
                    {editingMethod.archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
                    {editingMethod.archived ? "Restaurar" : "Archivar"}
                  </Button>
                ) : null}
                <Button type="submit" className="h-12 flex-1 text-base" disabled={pending}>
                  Guardar
                </Button>
              </div>
            </form>
          ) : null}
        </DrawerContent>
      </Drawer>
    </div>
  );
}
