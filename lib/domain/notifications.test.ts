import { describe, expect, it } from "vitest";
import { budgetProgress } from "./budgets";
import { dailyNotifications, type NotificationInput } from "./notifications";
import type { PlanInput } from "./planning";
import { computeStatements } from "./statement-balance";
import { defaultStatementDates, statementPayDate } from "./statements";

const visaConfig = { closingDay: 25, dueDay: 5 };

function input(today: string, overrides: Partial<NotificationInput> = {}): NotificationInput {
  const statements = computeStatements(
    ["2026-11", "2026-12", "2027-01"].map((period) => {
      const dates = defaultStatementDates(visaConfig, period);
      return {
        id: `visa-${period}`,
        ...dates,
        payDate: statementPayDate(visaConfig, dates),
        installmentsCents: period === "2026-11" ? 15_200_000 : 0,
        chargesCents: 0,
        paidCents: 0,
      };
    }),
    today,
  );
  const plan: PlanInput = {
    today,
    incomeSources: [{ id: "s", kind: "salary", name: "Sueldo", amountCents: 180_000_000, payDay: 5, active: true }],
    receivedIncome: [],
    cards: [{ id: "visa", name: "Visa", holderType: "own", holderName: null, config: visaConfig, statements }],
    bills: [
      { id: "exp", name: "Expensas", estimatedCents: 9_500_000, frequency: "monthly", anchorMonth: "2026-11", dueDay: 10, active: true, cardId: null },
    ],
    occurrences: [],
    debts: [],
  };
  return { plan, rents: [], budgets: [], ...overrides };
}

const titles = (i: NotificationInput) => dailyNotifications(i).map((n) => n.title);

describe("avisos diarios", () => {
  it("avisa 3 días antes y el mismo día del vencimiento", () => {
    expect(titles(input("2026-12-07"))).toEqual(["En 3 días vence Expensas"]);
    expect(titles(input("2026-12-10"))).toEqual(["Hoy vence Expensas"]);
    expect(titles(input("2026-12-08"))).toEqual([]);
  });

  it("no avisa si ya está pago", () => {
    const base = input("2026-12-10");
    const paid: NotificationInput = {
      ...base,
      plan: {
        ...base.plan,
        occurrences: [
          { id: "o", billId: "exp", period: "2026-12", dueDate: "2026-12-10", estimatedCents: 9_500_000, skipped: false, payment: { amountCents: 9_800_000, withCard: false } },
        ],
      },
    };
    expect(titles(paid)).toEqual([]);
  });

  it("el día de cobro pregunta si cobraste y avisa el resumen que vence", () => {
    const result = dailyNotifications(input("2026-12-05"));
    expect(result.map((n) => n.title)).toEqual(["Hoy vence Visa", "¿Cobraste?"]);
    expect(result[0]?.body).toMatch(/^Tenés que pagar \$\s152\.000\.$/);
    expect(result[0]?.url).toBe("/tarjetas/visa");
  });

  it("avisa el día antes del cierre de la tarjeta", () => {
    expect(titles(input("2026-12-24"))).toEqual(["Mañana cierra tu Visa"]);
  });

  it("alquiler: ajuste 15 días antes y fin de contrato 60 días antes", () => {
    const rents = [{ name: "Alquiler", nextAdjustmentDate: "2027-01-01", endDate: "2027-02-15" }];
    expect(titles(input("2026-12-17", { rents }))).toEqual([
      "En 15 días ajusta el alquiler",
      "En 60 días termina tu contrato de alquiler",
    ]);
  });

  it("presupuestos: un aviso por nivel y por mes, con clave estable", () => {
    const budgets = budgetProgress(
      [{ categoryId: "super", monthlyCents: 10_000_000 }, { categoryId: "ropa", monthlyCents: 5_000_000 }],
      new Map([["super", 8_500_000], ["ropa", 1_000_000]]),
    ).map((b) => ({ ...b, name: b.categoryId === "super" ? "Súper" : "Ropa" }));
    const result = dailyNotifications(input("2026-12-08", { budgets }));
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      key: "budget-super-2026-12-warn",
      title: "Ya usaste el 85% del presupuesto de Súper",
    });
  });
});
