"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import type { ActionResult } from "@/lib/types";

type ButtonProps = React.ComponentProps<typeof Button>;

/**
 * Botón que abre un bottom sheet con un formulario. Se encarga del estado
 * pendiente, de mostrar el error y de cerrar cuando la acción sale bien.
 */
export function FormDrawer({
  trigger,
  triggerProps,
  title,
  submitLabel = "Guardar",
  successMessage,
  onSubmit,
  onOpen,
  children,
}: {
  trigger: React.ReactNode;
  triggerProps?: ButtonProps;
  title: string;
  submitLabel?: string;
  successMessage?: string;
  /** Devuelve un texto de error de validación local, o el resultado de la acción. */
  onSubmit: () => Promise<ActionResult> | string;
  onOpen?: () => void;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    const outcome = onSubmit();
    if (typeof outcome === "string") {
      setError(outcome);
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await outcome;
      if (result.ok) {
        setOpen(false);
        if (successMessage) toast.success(successMessage);
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <>
      <Button
        type="button"
        {...triggerProps}
        onClick={() => {
          setError(null);
          onOpen?.();
          setOpen(true);
        }}
      >
        {trigger}
      </Button>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent className="mx-auto max-w-xl data-[swipe-axis=y]:[--drawer-content-max-height:calc(100dvh-1rem)]">
          <form
            className="flex min-h-0 flex-col gap-4 overflow-y-auto p-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]"
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
          >
            <DrawerTitle>{title}</DrawerTitle>
            {children}
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <Button type="submit" className="h-12 text-base" disabled={pending}>
              {pending ? "Guardando…" : submitLabel}
            </Button>
          </form>
        </DrawerContent>
      </Drawer>
    </>
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export const inputClass =
  "h-11 w-full rounded-lg border bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";
