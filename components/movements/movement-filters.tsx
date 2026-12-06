"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { addMonthsISO, formatMonth, type ISOMonth } from "@/lib/domain/dates";
import type { Category, PaymentMethod } from "@/lib/types";
import { cn } from "@/lib/utils";

export type FilterValues = {
  mes: ISOMonth;
  tipo: string;
  cat: string;
  medio: string;
  q: string;
};

const selectClass = (active: boolean) =>
  cn(
    "h-9 max-w-40 shrink-0 appearance-none truncate rounded-full border px-3 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
    active ? "border-primary bg-primary text-primary-foreground" : "bg-background",
  );

export function MovementFilters({
  values,
  currentMonth,
  categories,
  paymentMethods,
}: {
  values: FilterValues;
  currentMonth: ISOMonth;
  categories: Category[];
  paymentMethods: PaymentMethod[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [search, setSearch] = useState(values.q);

  function href(next: Partial<FilterValues>) {
    const merged = { ...values, ...next };
    const params = new URLSearchParams();
    if (merged.mes !== currentMonth) params.set("mes", merged.mes);
    if (merged.tipo) params.set("tipo", merged.tipo);
    if (merged.cat) params.set("cat", merged.cat);
    if (merged.medio) params.set("medio", merged.medio);
    if (merged.q.trim()) params.set("q", merged.q.trim());
    const query = params.toString();
    return query ? `${pathname}?${query}` : pathname;
  }

  function apply(next: Partial<FilterValues>) {
    startTransition(() => router.replace(href(next), { scroll: false }));
  }

  // Búsqueda con demora para no navegar en cada tecla.
  useEffect(() => {
    if (search.trim() === values.q) return;
    const timer = setTimeout(() => apply({ q: search }), 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const visibleCategories = categories.filter(
    (c) => (!c.archived || c.id === values.cat) && (!values.tipo || c.kind === values.tipo),
  );
  const visibleMethods = paymentMethods.filter((m) => !m.archived || m.id === values.medio);
  const hasFilters = Boolean(values.tipo || values.cat || values.medio || values.q);

  return (
    <div className={cn("flex flex-col gap-3", pending && "opacity-70")}>
      <div className="flex items-center justify-between">
        <Link
          href={href({ mes: addMonthsISO(values.mes, -1) })}
          replace
          scroll={false}
          aria-label="Mes anterior"
          className="flex size-10 items-center justify-center rounded-full active:bg-muted"
        >
          <ChevronLeft className="size-5" aria-hidden />
        </Link>
        <span className="text-base font-medium first-letter:uppercase">{formatMonth(values.mes)}</span>
        {values.mes < currentMonth ? (
          <Link
            href={href({ mes: addMonthsISO(values.mes, 1) })}
            replace
            scroll={false}
            aria-label="Mes siguiente"
            className="flex size-10 items-center justify-center rounded-full active:bg-muted"
          >
            <ChevronRight className="size-5" aria-hidden />
          </Link>
        ) : (
          <span className="size-10" />
        )}
      </div>

      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar por descripción"
          aria-label="Buscar por descripción"
          className="h-10 w-full rounded-full border bg-background pr-3 pl-9 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
        <select
          aria-label="Tipo"
          value={values.tipo}
          onChange={(event) => apply({ tipo: event.target.value, cat: "" })}
          className={selectClass(Boolean(values.tipo))}
        >
          <option value="">Tipo</option>
          <option value="expense">Gastos</option>
          <option value="income">Ingresos</option>
        </select>
        <select
          aria-label="Categoría"
          value={values.cat}
          onChange={(event) => apply({ cat: event.target.value })}
          className={selectClass(Boolean(values.cat))}
        >
          <option value="">Categoría</option>
          {visibleCategories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Medio de pago"
          value={values.medio}
          onChange={(event) => apply({ medio: event.target.value })}
          className={selectClass(Boolean(values.medio))}
        >
          <option value="">Medio de pago</option>
          {visibleMethods.map((method) => (
            <option key={method.id} value={method.id}>
              {method.name}
            </option>
          ))}
        </select>
        {hasFilters ? (
          <button
            type="button"
            onClick={() => {
              setSearch("");
              apply({ tipo: "", cat: "", medio: "", q: "" });
            }}
            className="flex h-9 shrink-0 items-center gap-1 rounded-full px-3 text-sm font-medium text-muted-foreground"
          >
            <X className="size-4" aria-hidden />
            Limpiar
          </button>
        ) : null}
      </div>
    </div>
  );
}
