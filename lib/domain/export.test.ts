import { describe, expect, it } from "vitest";
import { csvAmount, csvCell, movementsToCsv, summarizeByMonth, summarizeExpensesByCategory } from "./export";

describe("exportar a CSV", () => {
  it("formatea montos con coma decimal y sin miles", () => {
    expect(csvAmount(250000)).toBe("2500,00");
    expect(csvAmount(3333334)).toBe("33333,34");
    expect(csvAmount(5)).toBe("0,05");
  });

  it("escapa comillas, separadores y saltos de línea", () => {
    expect(csvCell("Coto")).toBe("Coto");
    expect(csvCell('Bar "El Sol"; cena')).toBe('"Bar ""El Sol""; cena"');
    expect(csvCell("dos\nlíneas")).toBe('"dos\nlíneas"');
    expect(csvCell(null)).toBe("");
  });

  it("neutraliza textos que una planilla tomaría como fórmula", () => {
    expect(csvCell("=HYPERLINK(\"http://x\")")).toBe("\"'=HYPERLINK(\"\"http://x\"\")\"");
    expect(csvCell("+54 11")).toBe("'+54 11");
    expect(csvCell("@juan")).toBe("'@juan");
    expect(csvCell("-descuento")).toBe("'-descuento");
  });

  it("arma el archivo con encabezado, BOM y una fila por movimiento", () => {
    const csv = movementsToCsv([
      { date: "2026-12-05", kind: "expense", amountCents: 3000000, category: "Hogar", paymentMethod: "Visa", description: "Heladera", installmentsCount: 3 },
      { date: "2026-12-04", kind: "income", amountCents: 180000000, category: "Sueldo", paymentMethod: "Banco", description: null, installmentsCount: null },
      { date: "2026-12-03", kind: "card_payment", amountCents: 15200050, category: null, paymentMethod: "Banco", description: "Pago Visa", installmentsCount: null },
    ]);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv.slice(1).split("\r\n")).toEqual([
      "Fecha;Tipo;Monto;Categoría;Medio de pago;Descripción;Cuotas",
      "2026-12-05;Gasto;30000,00;Hogar;Visa;Heladera;3",
      "2026-12-04;Ingreso;1800000,00;Sueldo;Banco;;",
      "2026-12-03;Pago de tarjeta;152000,50;;Banco;Pago Visa;",
      "",
    ]);
  });
});

describe("resúmenes para la planilla", () => {
  const rows = [
    { date: "2026-12-05", kind: "expense", amountCents: 3000000, category: "Hogar", paymentMethod: "Visa", description: null, installmentsCount: 3 },
    { date: "2026-12-04", kind: "income", amountCents: 180000000, category: "Sueldo", paymentMethod: "Banco", description: null, installmentsCount: null },
    { date: "2026-12-03", kind: "card_payment", amountCents: 15200050, category: null, paymentMethod: "Banco", description: null, installmentsCount: null },
    { date: "2026-11-20", kind: "expense", amountCents: 1000000, category: null, paymentMethod: "Efectivo", description: null, installmentsCount: null },
    { date: "2026-11-02", kind: "expense", amountCents: 6000000, category: "Hogar", paymentMethod: "Efectivo", description: null, installmentsCount: null },
  ];

  it("suma ingresos y gastos por mes sin contar pagos de tarjeta", () => {
    expect(summarizeByMonth(rows)).toEqual([
      { month: "2026-12", incomeCents: 180000000, expenseCents: 3000000, balanceCents: 177000000 },
      { month: "2026-11", incomeCents: 0, expenseCents: 7000000, balanceCents: -7000000 },
    ]);
  });

  it("ordena los gastos por categoría de mayor a menor con su porcentaje", () => {
    expect(summarizeExpensesByCategory(rows)).toEqual([
      { category: "Hogar", totalCents: 9000000, share: 0.9 },
      { category: "Sin categoría", totalCents: 1000000, share: 0.1 },
    ]);
    expect(summarizeExpensesByCategory([])).toEqual([]);
  });
});
