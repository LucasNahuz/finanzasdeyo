import { describe, expect, it } from "vitest";
import { frequentExpenses, rankByUse, suggestDescriptions, type RecentEntry } from "./quick-add";

const e = (
  description: string | null,
  amountCents: number,
  categoryId: string,
  paymentMethodId = "efectivo",
  kind: "expense" | "income" = "expense",
): RecentEntry => ({ kind, amountCents, categoryId, paymentMethodId, description });

// Del más nuevo al más viejo.
const recent: RecentEntry[] = [
  e("Café", 250000, "salidas", "mp"),
  e("Subte", 90000, "transporte"),
  e("café", 250000, "salidas", "efectivo"),
  e("Coto", 4500000, "super"),
  e("Subte", 90000, "transporte"),
  e("Subte", 90000, "transporte"),
  e("Cafetera", 9000000, "hogar"),
  e(null, 120000, "super"),
  e("Sueldo", 100000000, "sueldo", "banco", "income"),
];

describe("rankByUse", () => {
  it("ordena por uso y mantiene el orden original en los empates", () => {
    const categories = [{ id: "alquiler" }, { id: "super" }, { id: "transporte" }, { id: "luz" }];
    expect(rankByUse(categories, recent).map((c) => c.id)).toEqual([
      "transporte",
      "super",
      "alquiler",
      "luz",
    ]);
  });
});

describe("frequentExpenses", () => {
  it("agrupa por descripción, monto y categoría, ignorando mayúsculas", () => {
    const result = frequentExpenses(recent);
    expect(result.map((f) => [f.description, f.count])).toEqual([
      ["Subte", 3],
      ["Café", 2],
    ]);
  });

  it("sugiere el medio de pago del uso más reciente", () => {
    expect(frequentExpenses(recent).find((f) => f.description === "Café")?.paymentMethodId).toBe(
      "mp",
    );
  });

  it("no incluye ingresos ni gastos sin descripción", () => {
    const keys = frequentExpenses(recent, 10, 1).map((f) => f.description);
    expect(keys).not.toContain("Sueldo");
    expect(keys).toHaveLength(4);
  });
});

describe("suggestDescriptions", () => {
  it("prioriza las que empiezan con lo tipeado y trae la categoría", () => {
    expect(suggestDescriptions(recent, "caf", "expense")).toEqual([
      { description: "Café", categoryId: "salidas", count: 2 },
      { description: "Cafetera", categoryId: "hogar", count: 1 },
    ]);
  });

  it("ignora acentos y no sugiere lo que ya está escrito entero", () => {
    expect(suggestDescriptions(recent, "CAFE", "expense").map((s) => s.description)).toEqual([
      "Cafetera",
    ]);
  });

  it("separa gastos de ingresos", () => {
    expect(suggestDescriptions(recent, "su", "income").map((s) => s.description)).toEqual([
      "Sueldo",
    ]);
    expect(suggestDescriptions(recent, "", "expense")).toEqual([]);
  });
});
