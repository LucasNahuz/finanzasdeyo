"use client";

import { cn } from "@/lib/utils";

/** Campo de monto en pesos. Guarda el texto tal cual; se convierte con parseAmount al enviar. */
export function AmountInput({
  id,
  value,
  onChange,
  placeholder = "0",
  className,
  autoFocus,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
}) {
  return (
    <div className={cn("relative", className)}>
      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground">
        $
      </span>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        autoFocus={autoFocus}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value.replace(/[^\d.,]/g, ""))}
        className="h-11 w-full rounded-lg border bg-background pr-3 pl-7 text-base tabular-nums outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      />
    </div>
  );
}
