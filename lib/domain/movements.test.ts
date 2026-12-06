import { describe, expect, it } from "vitest";
import { groupByDay, sumByKind } from "./movements";

const movements = [
  { id: "a", kind: "expense", amountCents: 250000, date: "2026-12-05" },
  { id: "b", kind: "income", amountCents: 10000000, date: "2026-12-05" },
  { id: "c", kind: "expense", amountCents: 90000, date: "2026-12-04" },
  { id: "d", kind: "card_payment", amountCents: 5000000, date: "2026-12-04" },
];

describe("groupByDay", () => {
  it("agrupa por día y suma gastos e ingresos por separado", () => {
    const groups = groupByDay(movements);
    expect(groups.map((g) => [g.date, g.items.length, g.expenseCents, g.incomeCents])).toEqual([
      ["2026-12-05", 2, 250000, 10000000],
      ["2026-12-04", 2, 90000, 0],
    ]);
  });
});

describe("sumByKind", () => {
  it("un pago de tarjeta no cuenta como gasto", () => {
    expect(sumByKind(movements)).toEqual({ expenseCents: 340000, incomeCents: 10000000 });
  });
});
