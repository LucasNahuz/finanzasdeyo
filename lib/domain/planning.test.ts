import { describe, expect, it } from "vitest";
import { formatMoneyShort } from "./money";
import { planPurchase, splitAmount } from "./installments";
import {
  availableThisMonth,
  buildHorizon,
  buildMonthPlan,
  calendarEvents,
  daysLeftInMonth,
  releases,
  type PlanCard,
  type PlanInput,
} from "./planning";
import { computeStatements, type StatementInput } from "./statement-balance";
import { defaultStatementDates, statementPayDate, type CardConfig } from "./statements";

const TODAY = "2026-12-28";

/** Arma los resúmenes de una tarjeta a partir de compras (fecha, total, cuotas) y pagos. */
function cardWith(
  base: Pick<PlanCard, "id" | "name" | "holderType" | "holderName"> & { config: CardConfig },
  purchases: Array<{ date: string; totalCents: number; count: number }>,
  payments: Record<string, number> = {},
  today = TODAY,
): PlanCard {
  const byPeriod = new Map<string, number>();
  for (const purchase of purchases) {
    const plan = planPurchase(base.config, [], purchase.date, splitAmount(purchase.totalCents, purchase.count));
    for (const installment of plan) {
      byPeriod.set(installment.period, (byPeriod.get(installment.period) ?? 0) + installment.amountCents);
    }
  }
  const periods = ["2026-11", "2026-12", "2027-01", "2027-02", "2027-03", "2027-04", "2027-05"];
  const inputs: StatementInput[] = periods.map((period) => {
    const dates = defaultStatementDates(base.config, period);
    return {
      id: `${base.id}-${period}`,
      ...dates,
      payDate: statementPayDate(base.config, dates),
      installmentsCents: byPeriod.get(period) ?? 0,
      chargesCents: 0,
      paidCents: payments[period] ?? 0,
    };
  });
  return { ...base, statements: computeStatements(inputs, today) };
}

const visa = { id: "visa", name: "Visa", holderType: "own" as const, holderName: null, config: { closingDay: 25, dueDay: 5 } };
const papa = {
  id: "papa",
  name: "Visa de Papá",
  holderType: "third_party" as const,
  holderName: "Papá",
  config: { closingDay: 20, dueDay: 3, agreedPaymentDay: 1 },
};

function baseInput(overrides: Partial<PlanInput> = {}): PlanInput {
  return {
    today: TODAY,
    incomeSources: [
      { id: "salary", kind: "salary", name: "Sueldo", amountCents: 180_000_000, payDay: 5, active: true },
      { id: "sac", kind: "aguinaldo", name: "Aguinaldo", amountCents: null, payDay: null, active: true },
    ],
    receivedIncome: [],
    cards: [
      // $300.000 en 3 cuotas el 26/12 → $100.000 que vencen el 05/02, 05/03 y 05/04.
      // $60.000 en un pago el 10/01 → cierra el 25/01, vence el 05/02.
      cardWith(visa, [
        { date: "2026-12-26", totalCents: 30_000_000, count: 3 },
        { date: "2027-01-10", totalCents: 6_000_000, count: 1 },
      ]),
      // $120.000 en 6 cuotas el 10/01 → cierra el 20/01, le pago a papá el 01/02: $20.000.
      cardWith(papa, [{ date: "2027-01-10", totalCents: 12_000_000, count: 6 }]),
    ],
    bills: [
      { id: "rent", name: "Alquiler", estimatedCents: 45_000_000, frequency: "monthly", anchorMonth: "2026-12", dueDay: 10, active: true, cardId: null },
      { id: "exp", name: "Expensas", estimatedCents: 9_500_000, frequency: "monthly", anchorMonth: "2026-12", dueDay: 10, active: true, cardId: null },
    ],
    occurrences: [],
    debts: [
      {
        id: "loan",
        counterparty: "Banco Nación",
        closed: false,
        // Cuota 1 en septiembre de 2026; ya pagó 4 → la 6 vence el 12/02/2027.
        input: {
          totalCents: null,
          plan: { installmentCents: 8_500_000, installmentsCount: 12, installmentsPaidBefore: 4, dueDay: 12, firstMonth: "2026-09" },
          payments: [],
        },
        payments: [],
      },
    ],
    ...overrides,
  };
}

describe("planificación de un mes", () => {
  it("sueldo, alquiler, expensas, tarjeta propia con cuotas, la de papá y un préstamo → libre esperado", () => {
    const plan = buildMonthPlan(baseInput(), "2027-02");

    expect(plan.incomeCents).toBe(180_000_000);
    const byKey = Object.fromEntries(plan.commitments.map((c) => [c.label, c.amountCents]));
    expect(byKey).toEqual({
      Alquiler: 45_000_000,
      Expensas: 9_500_000,
      Visa: 16_000_000, // cuota 1 de 3 ($100.000) + compra en un pago ($60.000)
      "Papá · Visa de Papá": 2_000_000,
      "Banco Nación": 8_500_000,
    });
    // 450.000 + 95.000 + 160.000 + 20.000 + 85.000 = 810.000
    expect(plan.committedCents).toBe(81_000_000);
    expect(plan.freeCents).toBe(180_000_000 - 81_000_000);
    expect(plan.pendingCents).toBe(81_000_000);
    expect(plan.groups.map((g) => g.group)).toEqual(["fixed", "card", "third_party", "debt"]);
  });

  it("el vencimiento sale de las fechas del resumen y del día acordado con papá", () => {
    const plan = buildMonthPlan(baseInput(), "2027-02");
    const dates = Object.fromEntries(plan.commitments.map((c) => [c.label, c.date]));
    expect(dates.Visa).toBe("2027-02-05");
    expect(dates["Papá · Visa de Papá"]).toBe("2027-02-01");
    expect(dates["Banco Nación"]).toBe("2027-02-12");
  });

  it("en diciembre suma el aguinaldo (50% del sueldo)", () => {
    expect(buildMonthPlan(baseInput(), "2026-12").incomeCents).toBe(270_000_000);
  });

  it("un cobro confirmado reemplaza al esperado y los extras se suman", () => {
    const plan = buildMonthPlan(
      baseInput({
        receivedIncome: [
          { sourceId: "salary", date: "2027-01-05", amountCents: 185_000_000 },
          { sourceId: null, date: "2027-01-20", amountCents: 5_000_000 },
        ],
      }),
      "2027-01",
    );
    expect(plan.incomeCents).toBe(190_000_000);
  });

  it("un fijo pagado cuenta por el monto real y deja de estar pendiente", () => {
    const plan = buildMonthPlan(
      baseInput({
        occurrences: [
          { id: "o1", billId: "exp", period: "2026-12", dueDate: "2026-12-10", estimatedCents: 9_500_000, skipped: false, payment: { amountCents: 10_200_000, withCard: false } },
          { id: "o2", billId: "rent", period: "2026-12", dueDate: "2026-12-10", estimatedCents: 45_000_000, skipped: false, payment: null },
        ],
      }),
      "2026-12",
    );
    const expensas = plan.commitments.find((c) => c.label === "Expensas");
    expect(expensas).toMatchObject({ plannedCents: 9_500_000, paidCents: 10_200_000, pendingCents: 0 });
    const alquiler = plan.commitments.find((c) => c.label === "Alquiler");
    expect(alquiler).toMatchObject({ paidCents: 0, pendingCents: 45_000_000 });
  });

  it("un fijo omitido no cuenta, y uno vencido del mes pasado se suma al mes actual", () => {
    const plan = buildMonthPlan(
      baseInput({
        occurrences: [
          { id: "o1", billId: "exp", period: "2026-12", dueDate: "2026-12-10", estimatedCents: 9_500_000, skipped: true, payment: null },
          { id: "o0", billId: "exp", period: "2026-11", dueDate: "2026-11-10", estimatedCents: 9_000_000, skipped: false, payment: null },
        ],
      }),
      "2026-12",
    );
    const expensas = plan.commitments.filter((c) => c.label === "Expensas");
    expect(expensas.map((c) => c.pendingCents)).toEqual([9_000_000]);
  });

  it("un fijo con débito automático en tarjeta se paga con el resumen, no aparte", () => {
    const input = baseInput({
      bills: [
        // Vence el 15/01 → cierra el 25/01 → se paga con el resumen del 05/02.
        { id: "net", name: "Internet", estimatedCents: 3_200_000, frequency: "monthly", anchorMonth: "2026-12", dueDay: 15, active: true, cardId: "visa" },
      ],
    });
    const enero = buildMonthPlan(input, "2027-01");
    expect(enero.commitments.some((c) => c.label === "Internet")).toBe(false);

    const febrero = buildMonthPlan(input, "2027-02");
    const visaFeb = febrero.commitments.find((c) => c.label === "Visa");
    expect(visaFeb?.amountCents).toBe(16_000_000 + 3_200_000);
    expect(visaFeb?.detail).toContainEqual({ label: "Internet (estimado)", amountCents: 3_200_000 });
  });

  it("un fijo pagado con tarjeta no se cuenta dos veces", () => {
    const plan = buildMonthPlan(
      baseInput({
        occurrences: [
          { id: "o1", billId: "exp", period: "2027-01", dueDate: "2027-01-10", estimatedCents: 9_500_000, skipped: false, payment: { amountCents: 9_500_000, withCard: true } },
        ],
      }),
      "2027-01",
    );
    expect(plan.commitments.some((c) => c.label === "Expensas")).toBe(false);
  });

  it("un pago parcial vencido pasa al mes siguiente como saldo anterior", () => {
    // Resumen de diciembre (vence 05/01) de $100.000; pagó $40.000 y ya pasó el vencimiento.
    const card = cardWith(visa, [{ date: "2026-12-10", totalCents: 10_000_000, count: 1 }], { "2026-12": 4_000_000 }, "2027-01-10");
    const input = baseInput({ today: "2027-01-10", cards: [card], bills: [], debts: [] });
    const enero = buildMonthPlan(input, "2027-01").commitments.find((c) => c.label === "Visa");
    expect(enero).toMatchObject({ paidCents: 4_000_000, pendingCents: 0, amountCents: 4_000_000 });
    const febrero = buildMonthPlan(input, "2027-02").commitments.find((c) => c.label === "Visa");
    expect(febrero?.amountCents).toBe(6_000_000);
    expect(febrero?.detail).toContainEqual({ label: "Saldo anterior", amountCents: 6_000_000 });
  });

  it("préstamo: lo pagado este mes cuenta como real y la cuota atrasada se suma al mes actual", () => {
    const input = baseInput({ today: "2027-01-20" });
    // Cuota 5 vencía el 12/01 y no se pagó: sigue pendiente en enero.
    expect(buildMonthPlan(input, "2027-01").commitments.find((c) => c.group === "debt")).toMatchObject({
      pendingCents: 8_500_000,
    });
    const paid = baseInput({
      today: "2027-01-20",
      debts: [
        {
          ...input.debts[0]!,
          input: { ...input.debts[0]!.input, payments: [{ amountCents: 8_500_000 }] },
          payments: [{ date: "2027-01-12", amountCents: 8_500_000 }],
        },
      ],
    });
    expect(buildMonthPlan(paid, "2027-01").commitments.find((c) => c.group === "debt")).toMatchObject({
      paidCents: 8_500_000,
      pendingCents: 0,
    });
  });
});

describe("horizonte y avisos", () => {
  it("arma los próximos meses y baja cuando terminan las cuotas", () => {
    const horizon = buildHorizon(baseInput(), "2027-02", 4);
    expect(horizon.map((p) => p.month)).toEqual(["2027-02", "2027-03", "2027-04", "2027-05"]);
    const visaByMonth = horizon.map((p) => p.commitments.find((c) => c.label === "Visa")?.amountCents ?? 0);
    expect(visaByMonth).toEqual([16_000_000, 10_000_000, 10_000_000, 0]);
  });

  it("avisa el mes siguiente a la última cuota", () => {
    const result = releases(
      [
        { label: "Heladera", lastMonth: "2027-03", amountCents: 10_000_000 },
        { label: "Zapatillas", lastMonth: "2027-03", amountCents: 2_500_000 },
        { label: "Banco", lastMonth: "2027-08", amountCents: 8_500_000 },
      ],
      ["2027-02", "2027-03", "2027-04", "2027-05"],
    );
    expect(result).toEqual([
      { month: "2027-04", amountCents: 12_500_000, labels: ["Heladera", "Zapatillas"] },
    ]);
  });
});

describe("disponible del mes", () => {
  it("ingresos − lo que ya salió − lo que falta pagar, repartido en los días que quedan", () => {
    expect(daysLeftInMonth("2026-12-28")).toBe(4);
    expect(daysLeftInMonth("2027-02-01")).toBe(28);
    expect(
      availableThisMonth({ today: "2026-12-28", incomeCents: 180_000_000, cashOutCents: 90_000_000, pendingCents: 50_000_000 }),
    ).toEqual({ availableCents: 40_000_000, daysLeft: 4, perDayCents: 10_000_000 });
  });

  it("si no queda disponible, no hay monto por día", () => {
    const result = availableThisMonth({ today: "2026-12-28", incomeCents: 100, cashOutCents: 200, pendingCents: 0 });
    expect(result.availableCents).toBe(-100);
    expect(result.perDayCents).toBe(0);
  });
});

describe("calendario", () => {
  it("junta cobros, vencimientos, cierres de tarjeta y fechas del alquiler", () => {
    const events = calendarEvents(baseInput(), "2027-02", [
      { name: "Alquiler", nextAdjustmentDate: "2027-02-01", endDate: "2028-07-31" },
    ]);
    const labels = events.map((e) => `${e.date} ${e.label}`);
    expect(labels).toEqual([
      "2027-02-01 Ajuste de alquiler",
      "2027-02-01 Pagarle a Papá · Visa de Papá",
      "2027-02-05 Cobrás sueldo",
      "2027-02-05 Vence Visa",
      "2027-02-10 Alquiler",
      "2027-02-10 Expensas",
      "2027-02-12 Banco Nación",
      "2027-02-20 Cierra Visa de Papá",
      "2027-02-25 Cierra Visa",
    ]);
  });
});

describe("monto abreviado", () => {
  it("usa miles y millones", () => {
    expect(formatMoneyShort(81_000_000)).toBe("$ 810 mil");
    expect(formatMoneyShort(125_000_000)).toBe("$ 1,3 M");
    expect(formatMoneyShort(50_000)).toBe("$ 500");
  });
});
