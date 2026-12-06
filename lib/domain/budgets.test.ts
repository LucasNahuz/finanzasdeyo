import { describe, expect, it } from "vitest";
import { budgetAlert, budgetLevel, budgetProgress, variableBudgetsCents } from "./budgets";
import { goalSummary, plannedContribution, type GoalInput } from "./goals";
import { buildMonthPlan } from "./planning";

describe("presupuestos", () => {
  it("avisa al 80% y al 100%", () => {
    expect(budgetLevel(79_999, 100_000)).toBe("ok");
    expect(budgetLevel(80_000, 100_000)).toBe("warn");
    expect(budgetLevel(100_000, 100_000)).toBe("over");
  });

  it("ordena del más cerca del límite al más lejos", () => {
    const result = budgetProgress(
      [
        { categoryId: "super", monthlyCents: 20_000_000 },
        { categoryId: "salidas", monthlyCents: 5_000_000 },
        { categoryId: "ropa", monthlyCents: 8_000_000 },
      ],
      new Map([["super", 9_000_000], ["salidas", 5_600_000]]),
    );
    expect(result.map((b) => [b.categoryId, b.level, b.remainingCents])).toEqual([
      ["salidas", "over", -600_000],
      ["super", "ok", 11_000_000],
      ["ropa", "ok", 8_000_000],
    ]);
  });

  it("solo avisa cuando el gasto cruza un umbral", () => {
    expect(budgetAlert(70_000, 78_000, 100_000)).toBeNull();
    expect(budgetAlert(70_000, 85_000, 100_000)).toBe("warn");
    expect(budgetAlert(85_000, 90_000, 100_000)).toBeNull();
    expect(budgetAlert(90_000, 100_000, 100_000)).toBe("over");
    expect(budgetAlert(70_000, 120_000, 100_000)).toBe("over");
    expect(budgetAlert(110_000, 120_000, 100_000)).toBeNull();
  });

  it("no reserva dos veces lo que ya es un gasto fijo", () => {
    const budgets = [
      { categoryId: "alquiler", monthlyCents: 45_000_000 },
      { categoryId: "super", monthlyCents: 20_000_000 },
      { categoryId: "salidas", monthlyCents: 5_000_000 },
    ];
    expect(variableBudgetsCents(budgets, new Set(["alquiler"]))).toBe(25_000_000);
  });
});

describe("metas de ahorro", () => {
  const goal: GoalInput = {
    targetCents: 100_000_000,
    targetDate: "2027-06-30",
    monthlyCents: 10_000_000,
    movements: [
      { kind: "savings_deposit", amountCents: 30_000_000, date: "2026-10-05" },
      { kind: "savings_withdrawal", amountCents: 5_000_000, date: "2026-11-02" },
      { kind: "savings_deposit", amountCents: 4_000_000, date: "2026-12-03" },
    ],
  };

  it("suma aportes, resta retiros y calcula lo que falta", () => {
    const summary = goalSummary(goal, "2026-12-06");
    expect(summary).toMatchObject({
      savedCents: 29_000_000,
      remainingCents: 71_000_000,
      reached: false,
      depositedThisMonthCents: 4_000_000,
      pendingThisMonthCents: 6_000_000,
    });
    expect(summary.progress).toBeCloseTo(0.29);
    // Dic a jun = 7 meses → 71.000.000 / 7.
    expect(summary.neededMonthlyCents).toBe(10_142_858);
    // Después de completar diciembre faltan 65.000.000 → 7 meses más.
    expect(summary.etaMonth).toBe("2027-07");
  });

  it("el aporte planificado se achica al final y después se corta", () => {
    const short: GoalInput = { ...goal, targetCents: 50_000_000 };
    // Faltan 21.000.000: dic 6.000.000, ene 10.000.000, feb 5.000.000, mar 0.
    expect(["2026-12", "2027-01", "2027-02", "2027-03"].map((m) => plannedContribution(short, "2026-12-06", m))).toEqual([
      6_000_000, 10_000_000, 5_000_000, 0,
    ]);
  });

  it("una meta cumplida no pide más aportes", () => {
    const done: GoalInput = { ...goal, targetCents: 20_000_000 };
    expect(goalSummary(done, "2026-12-06")).toMatchObject({ reached: true, pendingThisMonthCents: 0, etaMonth: null });
  });

  it("el aporte mensual cuenta como compromiso en la planificación", () => {
    const plan = buildMonthPlan(
      {
        today: "2026-12-06",
        incomeSources: [{ id: "s", kind: "salary", name: "Sueldo", amountCents: 180_000_000, payDay: 5, active: true }],
        receivedIncome: [],
        cards: [],
        bills: [],
        occurrences: [],
        debts: [],
        goals: [{ id: "g", name: "Fondo de emergencia", input: goal }],
      },
      "2027-01",
    );
    expect(plan.groups.map((g) => g.group)).toEqual(["goal"]);
    expect(plan.freeCents).toBe(170_000_000);
  });
});
