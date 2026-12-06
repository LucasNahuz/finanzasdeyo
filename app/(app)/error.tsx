"use client";

import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Pantalla de error de la app: la navegación inferior sigue visible. */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="flex flex-col items-center gap-4 rounded-xl border border-dashed p-8 text-center">
      <TriangleAlert className="size-8 text-amber-600 dark:text-amber-400" aria-hidden />
      <div>
        <h1 className="text-lg font-semibold">Algo salió mal</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          No pude cargar esta pantalla. Tus datos están a salvo: suele ser un problema de conexión.
        </p>
      </div>
      <Button type="button" className="h-12 px-6 text-base" onClick={() => retry()}>
        Reintentar
      </Button>
    </div>
  );
}
