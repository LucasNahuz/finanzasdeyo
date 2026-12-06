"use client";

import { createContext, Suspense, use, useCallback, useMemo, useState } from "react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import type { AppData } from "@/lib/queries/app-data";
import type { Movement } from "@/lib/types";
import { QuickAddForm } from "./quick-add-form";

/** Datos para abrir la carga rápida ya completada (por ejemplo, leídos de un comprobante). */
export type QuickAddPrefill = {
  amountCents?: number | null;
  date?: string | null;
  description?: string | null;
  /** Nombre de la app o banco: si coincide con un medio de pago, queda elegido. */
  methodHint?: string | null;
};

type QuickAddContextValue = {
  openNew: (prefill?: QuickAddPrefill) => void;
  openEdit: (movement: Movement) => void;
};

const QuickAddContext = createContext<QuickAddContextValue | null>(null);

export function useQuickAdd() {
  const value = use(QuickAddContext);
  if (!value) throw new Error("useQuickAdd tiene que usarse dentro de QuickAddProvider");
  return value;
}

type SheetState = {
  open: boolean;
  editing: Movement | null;
  prefill: QuickAddPrefill | null;
  session: number;
};

export function QuickAddProvider({
  dataPromise,
  children,
}: {
  dataPromise: Promise<AppData>;
  children: React.ReactNode;
}) {
  const [state, setState] = useState<SheetState>({
    open: false,
    editing: null,
    prefill: null,
    session: 0,
  });

  const openNew = useCallback(
    (prefill?: QuickAddPrefill) =>
      setState((s) => ({ open: true, editing: null, prefill: prefill ?? null, session: s.session + 1 })),
    [],
  );
  const openEdit = useCallback(
    (movement: Movement) =>
      setState((s) => ({ open: true, editing: movement, prefill: null, session: s.session + 1 })),
    [],
  );
  const close = useCallback(() => setState((s) => ({ ...s, open: false })), []);
  const value = useMemo(() => ({ openNew, openEdit }), [openNew, openEdit]);

  return (
    <QuickAddContext value={value}>
      {children}
      <Drawer open={state.open} onOpenChange={(open) => !open && close()}>
        <DrawerContent
          className="mx-auto max-w-xl data-[swipe-axis=y]:[--drawer-content-max-height:calc(100dvh-1rem)]"
          aria-describedby={undefined}
        >
          <DrawerTitle className="sr-only">
            {state.editing ? "Editar movimiento" : "Cargar un movimiento"}
          </DrawerTitle>
          <DrawerDescription className="sr-only">
            Ingresá el monto, elegí la categoría y guardá.
          </DrawerDescription>
          <Suspense fallback={<div className="h-96 animate-pulse" aria-busy="true" />}>
            {/* `key` reinicia el formulario cada vez que se abre. */}
            <QuickAddForm
              key={state.session}
              dataPromise={dataPromise}
              editing={state.editing}
              prefill={state.prefill}
              onClose={close}
            />
          </Suspense>
        </DrawerContent>
      </Drawer>
    </QuickAddContext>
  );
}
