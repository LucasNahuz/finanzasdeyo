import "server-only";
import ExcelJS from "exceljs";
import { formatMonth } from "@/lib/domain/dates";
import {
  KIND_LABELS,
  summarizeByMonth,
  summarizeExpensesByCategory,
  type ExportRow,
} from "@/lib/domain/export";

// Colores de la marca (ARGB, como los pide Excel).
const VIOLET = "FF6D28D9";
const DARK = "FF1F0B3D";
const LIGHT = "FFF5F3FF";
const BORDER = "FFE6DFF5";
const GREEN = "FF047857";
const RED = "FFB91C1C";
const MONEY = '"$" #,##0.00;[Red]-"$" #,##0.00';

type Sheet = ExcelJS.Worksheet;

/** Fecha ISO → fecha de planilla (Excel no maneja zonas: se guarda el día tal cual). */
function sheetDate(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Título arriba, encabezado violeta fijo, filtros, filas alternadas y bordes suaves. */
function styleTable(sheet: Sheet, title: string, subtitle: string, columns: number, dataRows: number) {
  sheet.mergeCells(1, 1, 1, columns);
  sheet.mergeCells(2, 1, 2, columns);
  const titleCell = sheet.getCell(1, 1);
  titleCell.value = title;
  titleCell.font = { name: "Calibri", size: 16, bold: true, color: { argb: DARK } };
  sheet.getRow(1).height = 26;
  const subtitleCell = sheet.getCell(2, 1);
  subtitleCell.value = subtitle;
  subtitleCell.font = { name: "Calibri", size: 10, color: { argb: "FF675A80" } };

  const header = sheet.getRow(4);
  header.height = 22;
  for (let col = 1; col <= columns; col++) {
    const cell = header.getCell(col);
    cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: VIOLET } };
    cell.alignment = { vertical: "middle", horizontal: cell.alignment?.horizontal ?? "left" };
  }
  for (let r = 5; r < 5 + dataRows; r++) {
    const row = sheet.getRow(r);
    for (let col = 1; col <= columns; col++) {
      const cell = row.getCell(col);
      cell.border = { bottom: { style: "thin", color: { argb: BORDER } } };
      if ((r - 5) % 2 === 1) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: LIGHT } };
    }
  }
  sheet.views = [{ state: "frozen", ySplit: 4, showGridLines: false }];
  if (dataRows > 0) sheet.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + dataRows, column: columns } };
  sheet.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
}

function totalRow(sheet: Sheet, rowNumber: number, columns: number) {
  const row = sheet.getRow(rowNumber);
  for (let col = 1; col <= columns; col++) {
    const cell = row.getCell(col);
    cell.font = { ...(cell.font ?? {}), name: "Calibri", bold: true };
    cell.border = { top: { style: "medium", color: { argb: VIOLET } } };
  }
}

/** Planilla de Excel con los movimientos y dos resúmenes (por mes y por categoría). */
export async function movementsToXlsx(rows: readonly ExportRow[], today: string): Promise<ArrayBuffer> {
  const book = new ExcelJS.Workbook();
  book.creator = "finanzasDeYo";
  book.created = new Date();
  const exported = `Exportado el ${today.split("-").reverse().join("/")}`;

  // --- Movimientos ---
  const movements = book.addWorksheet("Movimientos", { properties: { tabColor: { argb: VIOLET } } });
  movements.columns = [
    { key: "date", width: 13, style: { numFmt: "dd/mm/yyyy", alignment: { horizontal: "left" } } },
    { key: "kind", width: 18 },
    { key: "category", width: 22 },
    { key: "description", width: 38 },
    { key: "method", width: 22 },
    { key: "installments", width: 9, style: { alignment: { horizontal: "center" } } },
    { key: "amount", width: 18, style: { numFmt: MONEY, alignment: { horizontal: "right" } } },
  ];
  movements.getRow(4).values = ["Fecha", "Tipo", "Categoría", "Descripción", "Medio de pago", "Cuotas", "Monto"];
  movements.getCell(4, 6).alignment = { horizontal: "center" };
  movements.getCell(4, 7).alignment = { horizontal: "right" };
  rows.forEach((row, index) => {
    const line = movements.getRow(5 + index);
    // Los textos van como texto plano: Excel no los evalúa como fórmulas.
    line.values = [
      sheetDate(row.date),
      KIND_LABELS[row.kind] ?? row.kind,
      row.category ?? "",
      row.description ?? "",
      row.paymentMethod ?? "",
      row.installmentsCount && row.installmentsCount > 1 ? row.installmentsCount : null,
      row.amountCents / 100,
    ];
    const tone = row.kind === "income" ? GREEN : row.kind === "expense" ? DARK : "FF675A80";
    line.getCell(2).font = { name: "Calibri", color: { argb: tone } };
    line.getCell(7).font = { name: "Calibri", bold: row.kind === "income", color: { argb: tone } };
  });
  styleTable(movements, "finanzasDeYo · Movimientos", `${rows.length} movimientos · ${exported}`, 7, rows.length);

  // --- Resumen por mes ---
  const months = summarizeByMonth(rows);
  const byMonth = book.addWorksheet("Resumen por mes", { properties: { tabColor: { argb: "FFA855F7" } } });
  byMonth.columns = [
    { width: 20 },
    ...[1, 2, 3].map(() => ({ width: 20, style: { numFmt: MONEY, alignment: { horizontal: "right" as const } } })),
  ];
  byMonth.getRow(4).values = ["Mes", "Ingresos", "Gastos", "Balance"];
  for (const col of [2, 3, 4]) byMonth.getCell(4, col).alignment = { horizontal: "right" };
  months.forEach((month, index) => {
    const line = byMonth.getRow(5 + index);
    line.values = [capitalize(formatMonth(month.month)), month.incomeCents / 100, month.expenseCents / 100, month.balanceCents / 100];
    line.getCell(2).font = { name: "Calibri", color: { argb: GREEN } };
    line.getCell(4).font = { name: "Calibri", bold: true, color: { argb: month.balanceCents < 0 ? RED : GREEN } };
  });
  styleTable(byMonth, "finanzasDeYo · Resumen por mes", `Ingresos y gastos cargados (sin pagos de tarjeta ni de deudas) · ${exported}`, 4, months.length);
  if (months.length > 0) {
    const last = 4 + months.length;
    const total = byMonth.getRow(last + 1);
    // Fórmula + resultado ya calculado: así el total también se ve en visores que no recalculan (el celu).
    const sums = [
      months.reduce((sum, m) => sum + m.incomeCents, 0),
      months.reduce((sum, m) => sum + m.expenseCents, 0),
      months.reduce((sum, m) => sum + m.balanceCents, 0),
    ];
    total.values = ["Total", ...sums.map((sum, i) => ({ formula: `SUM(${"BCD".charAt(i)}5:${"BCD".charAt(i)}${last})`, result: sum / 100 }))];
    totalRow(byMonth, last + 1, 4);
  }

  // --- Gastos por categoría ---
  const categories = summarizeExpensesByCategory(rows);
  const byCategory = book.addWorksheet("Gastos por categoría", { properties: { tabColor: { argb: "FFC7FF3D" } } });
  byCategory.columns = [
    { width: 28 },
    { width: 20, style: { numFmt: MONEY, alignment: { horizontal: "right" } } },
    { width: 14, style: { numFmt: "0.0%", alignment: { horizontal: "right" } } },
  ];
  byCategory.getRow(4).values = ["Categoría", "Total gastado", "% del total"];
  for (const col of [2, 3]) byCategory.getCell(4, col).alignment = { horizontal: "right" };
  categories.forEach((category, index) => {
    byCategory.getRow(5 + index).values = [category.category, category.totalCents / 100, category.share];
  });
  styleTable(byCategory, "finanzasDeYo · Gastos por categoría", `Todos los gastos cargados · ${exported}`, 3, categories.length);
  if (categories.length > 0) {
    const last = 4 + categories.length;
    const spent = categories.reduce((sum, c) => sum + c.totalCents, 0);
    byCategory.getRow(last + 1).values = [
      "Total",
      { formula: `SUM(B5:B${last})`, result: spent / 100 },
      { formula: `SUM(C5:C${last})`, result: 1 },
    ];
    totalRow(byCategory, last + 1, 3);
  }

  return (await book.xlsx.writeBuffer()) as ArrayBuffer;
}
