import type { ISODate } from "./dates";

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
