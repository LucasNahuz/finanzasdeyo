"use client";

import { useState, useTransition } from "react";
import { Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { loadSampleData, resetAllData } from "@/lib/actions/data";

export function DataActions() {
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Datos de ejemplo</h2>
        <p className="text-sm text-muted-foreground">
          Carga unas semanas de gastos e ingresos inventados, una tarjeta propia y la de papá con
          compras en cuotas. Solo funciona si todavía no cargaste movimientos.
        </p>
        <Button
          variant="outline"
          className="h-12 text-base"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await loadSampleData();
              if (result.ok) toast.success(`Cargué ${result.count} movimientos de ejemplo`);
              else toast.error(result.error);
            })
          }
        >
          <Sparkles aria-hidden />
          Cargar datos de ejemplo
        </Button>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Borrar todo</h2>
        <p className="text-sm text-muted-foreground">
          Borra todos tus movimientos, categorías, medios de pago y configuración, y deja la app
          como recién instalada. Tu cuenta no se borra. No se puede deshacer.
        </p>
        {confirming ? (
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="h-12 flex-1 text-base"
              disabled={pending}
              onClick={() => setConfirming(false)}
            >
              Cancelar
            </Button>
            <Button
              variant="destructive"
              className="h-12 flex-1 text-base"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await resetAllData();
                  setConfirming(false);
                  if (result.ok) toast("Listo, borré todos tus datos.");
                  else toast.error(result.error);
                })
              }
            >
              Sí, borrar todo
            </Button>
          </div>
        ) : (
          <Button
            variant="destructive"
            className="h-12 text-base"
            disabled={pending}
            onClick={() => setConfirming(true)}
          >
            <Trash2 aria-hidden />
            Borrar todos mis datos
          </Button>
        )}
      </section>
    </div>
  );
}
