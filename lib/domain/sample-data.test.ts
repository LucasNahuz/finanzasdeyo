import { describe, expect, it } from "vitest";
import { buildSampleMovements } from "./sample-data";

describe("buildSampleMovements", () => {
  const sample = buildSampleMovements("2026-12-05");

  it("no genera movimientos en el futuro", () => {
    expect(sample.every((m) => m.date <= "2026-12-05")).toBe(true);
    expect(sample[0]?.date).toBe("2026-12-05");
  });

  it("incluye gastos repetidos (para los frecuentes) e ingresos", () => {
    expect(sample.filter((m) => m.description === "Subte").length).toBeGreaterThan(5);
    expect(sample.some((m) => m.kind === "income")).toBe(true);
    expect(sample.every((m) => Number.isInteger(m.amountCents) && m.amountCents > 0)).toBe(true);
  });
});
