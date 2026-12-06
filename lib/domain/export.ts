import { monthOf, type ISODate, type ISOMonth } from "./dates";

export type ExportRow = {
  date: ISODate;
  kind: string;
  amountCents: number;
  category: string | null;
  paymentMethod: string | null;
  description: string | null;
  installmentsCount: number | null;
};

export const KIND_LABELS: Record<string, string> = {
  expense: "Gasto",
  income: "Ingreso",
  card_payment: "Pago de tarjeta",
  debt_payment: "Pago de deuda",
  savings_deposit: "Aporte a meta",
  savings_withdrawal: "Retiro de meta",
};

/** Excel en español usa ";" como separador de columnas y "," como decimal. */
const SEPARATOR = ";";

/**
 * Escapa una celda. Además de comillas y saltos de línea, neutraliza los textos
 * que una planilla interpretaría como fórmula (los que empiezan con = + - @).
 */
export function csvCell(value: string | number | null): string {
  if (value === null) return "";
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Centavos → "1234,50" (sin separador de miles, para que la planilla lo lea como número). */
export function csvAmount(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, "0")}`;
}

/** Movimientos como CSV, con BOM para que Excel respete los acentos. */
export function movementsToCsv(rows: readonly ExportRow[]): string {
  const header = ["Fecha", "Tipo", "Monto", "Categoría", "Medio de pago", "Descripción", "Cuotas"];
  const lines = rows.map((row) =>
    [
      row.date,
      KIND_LABELS[row.kind] ?? row.kind,
      // El monto ya viene formateado: no pasa por el filtro de fórmulas.
      csvAmount(row.amountCents),
      csvCell(row.category),
      csvCell(row.paymentMethod),
      csvCell(row.description),
      row.installmentsCount && row.installmentsCount > 1 ? String(row.installmentsCount) : "",
    ].join(SEPARATOR),
  );
  return `﻿${[header.join(SEPARATOR), ...lines].join("\r\n")}\r\n`;
}

export type MonthSummary = { month: ISOMonth; incomeCents: number; expenseCents: number; balanceCents: number };
export type CategorySummary = { category: string; totalCents: number; share: number };

/**
 * Ingresos y gastos por mes, del más nuevo al más viejo. Solo cuentan los movimientos
 * de tipo ingreso y gasto: los pagos de tarjeta o deuda y los aportes a metas no se suman,
 * para no contar dos veces lo que ya figura como gasto.
 */
export function summarizeByMonth(rows: readonly ExportRow[]): MonthSummary[] {
  const byMonth = new Map<ISOMonth, MonthSummary>();
  for (const row of rows) {
    if (row.kind !== "income" && row.kind !== "expense") continue;
    const month = monthOf(row.date);
    const entry = byMonth.get(month) ?? { month, incomeCents: 0, expenseCents: 0, balanceCents: 0 };
    if (row.kind === "income") entry.incomeCents += row.amountCents;
    else entry.expenseCents += row.amountCents;
    entry.balanceCents = entry.incomeCents - entry.expenseCents;
    byMonth.set(month, entry);
  }
  return [...byMonth.values()].sort((a, b) => b.month.localeCompare(a.month));
}

/** Gastos acumulados por categoría, de mayor a menor, con su parte del total (0 a 1). */
export function summarizeExpensesByCategory(rows: readonly ExportRow[]): CategorySummary[] {
  const totals = new Map<string, number>();
  for (const row of rows) {
    if (row.kind !== "expense") continue;
    const category = row.category ?? "Sin categoría";
    totals.set(category, (totals.get(category) ?? 0) + row.amountCents);
  }
  const total = [...totals.values()].reduce((sum, cents) => sum + cents, 0);
  return [...totals.entries()]
    .map(([category, totalCents]) => ({ category, totalCents, share: total > 0 ? totalCents / total : 0 }))
    .sort((a, b) => b.totalCents - a.totalCents || a.category.localeCompare(b.category, "es"));
}
