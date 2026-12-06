"use client";

import { useState, useTransition } from "react";
import { Download, FileJson, FileSpreadsheet, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { loadSampleData, resetAllData } from "@/lib/actions/data";
import { cn } from "@/lib/utils";

export function DataActions() {
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Exportar y respaldar</h2>
        <p className="text-sm text-muted-foreground">
          La planilla de Excel trae todos tus movimientos ya ordenados, con filtros y un resumen
          por mes y por categoría. El CSV es el mismo listado en formato simple, por si lo querés
          importar en otro programa. El backup en JSON es una copia completa de tus datos:
          guardalo cada tanto en un lugar seguro, porque el plan gratis de Supabase no hace copias
          automáticas.
        </p>
        {/* Enlaces comunes (no <Link>): son descargas, no navegación. */}
        <a
          href="/api/export/xlsx"
          download
          className={cn(buttonVariants({ variant: "default" }), "h-12 text-base")}
        >
          <FileSpreadsheet aria-hidden />
          Exportar a Excel
        </a>
        <a
          href="/api/export/csv"
          download
          className={cn(buttonVariants({ variant: "outline" }), "h-12 text-base")}
        >
          <Download aria-hidden />
          Exportar movimientos (CSV)
        </a>
        <a
          href="/api/export/json"
          download
          className={cn(buttonVariants({ variant: "outline" }), "h-12 text-base")}
        >
          <FileJson aria-hidden />
          Descargar backup completo (JSON)
        </a>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Datos de ejemplo</h2>
        <p className="text-sm text-muted-foreground">
          Carga unas semanas de gastos e ingresos inventados, dos tarjetas con cuotas, gastos
          fijos, un préstamo, presupuestos y una meta. Solo funciona si todavía no cargaste
          movimientos.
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
          Borra todos tus movimientos, tarjetas, fijos, deudas, presupuestos, metas y
          configuración, y deja la app como recién instalada. Tu cuenta no se borra. No se puede
          deshacer: descargá un backup antes.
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
