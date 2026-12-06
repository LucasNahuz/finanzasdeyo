import { describe, expect, it } from "vitest";
import { consumptionForMonth } from "./consumption";
import {
  installmentAmounts,
  planOngoing,
  planPurchase,
  planReassignment,
  splitAmount,
} from "./installments";
import { cardDebtSummary, computeStatements, type StatementInput } from "./statement-balance";
import {
  defaultStatementDates,
  findStatementForPurchase,
  resolveStatement,
  statementPayDate,
  validateEditedDates,
  type CardConfig,
  type StatementDates,
} from "./statements";

// Tarjeta del enunciado: cierra el 25, vence el 5.
const card: CardConfig = { closingDay: 25, dueDay: 5 };

/** Vencimientos de las cuotas de una compra. */
function dueDates(purchaseDate: string, amounts: number[], known: StatementDates[] = []) {
  return planPurchase(card, known, purchaseDate, amounts).map(
    (installment) => resolveStatement(card, known, installment.period).dueDate,
  );
}

describe("asignación de compras a resúmenes", () => {
  it("compra del 20/12/2026 vence el 05/01/2027", () => {
    expect(findStatementForPurchase(card, [], "2026-12-20")).toEqual({
      period: "2026-12",
      closingDate: "2026-12-25",
      dueDate: "2027-01-05",
    });
  });

  it("compra del 26/12/2026 vence el 05/02/2027", () => {
    expect(findStatementForPurchase(card, [], "2026-12-26").dueDate).toBe("2027-02-05");
  });

  it("una compra el mismo día del cierre entra en ese resumen", () => {
    expect(findStatementForPurchase(card, [], "2026-12-25").period).toBe("2026-12");
  });

  it("cierre configurado el 31: en febrero de 2027 usa el 28", () => {
    const endOfMonth: CardConfig = { closingDay: 31, dueDay: 10 };
    expect(defaultStatementDates(endOfMonth, "2027-02")).toEqual({
      period: "2027-02",
      closingDate: "2027-02-28",
      dueDate: "2027-03-10",
    });
    expect(findStatementForPurchase(endOfMonth, [], "2027-02-28").period).toBe("2027-02");
    expect(findStatementForPurchase(endOfMonth, [], "2027-03-01").closingDate).toBe("2027-03-31");
  });

  it("vencimiento en el mismo mes del cierre cuando el día es posterior", () => {
    expect(defaultStatementDates({ closingDay: 5, dueDay: 20 }, "2027-03").dueDate).toBe(
      "2027-03-20",
    );
  });

  it("fecha de cierre editada a mano: la compra se asigna según la fecha real", () => {
    // El banco adelantó el cierre de diciembre al 22.
    const edited: StatementDates[] = [
      { period: "2026-12", closingDate: "2026-12-22", dueDate: "2027-01-04" },
    ];
    // Sin la edición, el 23/12 entraba en diciembre; con el cierre real pasa a enero.
    expect(findStatementForPurchase(card, [], "2026-12-23").period).toBe("2026-12");
    expect(findStatementForPurchase(card, edited, "2026-12-23").period).toBe("2027-01");
    expect(findStatementForPurchase(card, edited, "2026-12-22")).toEqual(edited[0]);
  });

  it("cierre editado que se corre al mes siguiente", () => {
    // El cierre de diciembre se pasó al 2 de enero.
    const edited: StatementDates[] = [
      { period: "2026-12", closingDate: "2027-01-02", dueDate: "2027-01-12" },
    ];
    expect(findStatementForPurchase(card, edited, "2026-12-30").period).toBe("2026-12");
    expect(findStatementForPurchase(card, edited, "2027-01-03").period).toBe("2027-01");
  });

  it("valida las fechas editadas contra los resúmenes vecinos", () => {
    const december = defaultStatementDates(card, "2026-12");
    const november = defaultStatementDates(card, "2026-11");
    const january = defaultStatementDates(card, "2027-01");
    expect(validateEditedDates(december, november, january)).toBeNull();
    expect(
      validateEditedDates({ ...december, dueDate: "2026-12-20" }, november, january),
    ).toMatch(/vencimiento/);
    expect(
      validateEditedDates({ ...december, closingDate: "2026-11-25" }, november, january),
    ).toMatch(/anterior/);
    expect(
      validateEditedDates({ ...december, closingDate: "2027-01-25", dueDate: "2027-02-05" }, november, january),
    ).toMatch(/siguiente/);
  });
});

describe("cuotas", () => {
  it("$30.000 en 3 cuotas el 26/12/2026: tres de $10.000 que vencen el 05/02, 05/03 y 05/04/2027", () => {
    const amounts = installmentAmounts({ mode: "total", totalCents: 3_000_000, count: 3 });
    expect(amounts).toEqual([1_000_000, 1_000_000, 1_000_000]);
    expect(dueDates("2026-12-26", amounts)).toEqual(["2027-02-05", "2027-03-05", "2027-04-05"]);
  });

  it("$100.000 en 3 cuotas: $33.333,34 + $33.333,33 + $33.333,33", () => {
    expect(splitAmount(10_000_000, 3)).toEqual([3_333_334, 3_333_333, 3_333_333]);
    expect(splitAmount(10_000_000, 3).reduce((a, b) => a + b)).toBe(10_000_000);
  });

  it("un pago es una sola cuota por el total", () => {
    expect(splitAmount(250_050, 1)).toEqual([250_050]);
  });

  it("con valor de cuota (cuotas con interés) no divide nada", () => {
    expect(installmentAmounts({ mode: "installment", installmentCents: 1_234_567, count: 6 })).toEqual(
      Array(6).fill(1_234_567),
    );
  });

  it("para el consumo, cuenta una cuota por mes desde el mes de la compra", () => {
    const plan = planPurchase(card, [], "2026-12-26", [1_000_000, 1_000_000, 1_000_000]);
    expect(plan.map((i) => [i.number, i.period, i.consumptionMonth])).toEqual([
      [1, "2027-01", "2026-12"],
      [2, "2027-02", "2027-01"],
      [3, "2027-03", "2027-02"],
    ]);
  });

  it('cuotas en curso "próxima 4 de 12": genera 9 cuotas desde el próximo resumen que vence', () => {
    // Hoy 10/12/2026: el resumen de noviembre ya venció (05/12); el próximo que vence
    // es el de diciembre (05/01/2027).
    const plan = planOngoing(card, [], "2026-12-10", {
      installmentCents: 1_500_000,
      nextNumber: 4,
      totalCount: 12,
    });
    expect(plan).toHaveLength(9);
    expect(plan[0]).toEqual({
      number: 4,
      amountCents: 1_500_000,
      period: "2026-12",
      consumptionMonth: "2026-12",
    });
    expect(plan.at(-1)).toMatchObject({ number: 12, period: "2027-08" });
  });

  it("cuotas en curso: si el resumen cerrado todavía no venció, arrancan en ese", () => {
    // Hoy 02/12/2026: el resumen de noviembre vence el 05/12, todavía no se pagó.
    const plan = planOngoing(card, [], "2026-12-02", {
      installmentCents: 1_000,
      nextNumber: 12,
      totalCount: 12,
    });
    expect(plan.map((i) => i.period)).toEqual(["2026-11"]);
  });

  it("al editar un cierre, mueve solo las cuotas que cambian y no toca resúmenes pagados", () => {
    const edited: StatementDates[] = [
      { period: "2026-12", closingDate: "2026-12-22", dueDate: "2027-01-04" },
    ];
    const purchases = [
      // Comprada el 23/12: estaba en diciembre y ahora corresponde a enero.
      { date: "2026-12-23", installments: [
        { id: "a1", number: 1, period: "2026-12" },
        { id: "a2", number: 2, period: "2027-01" },
      ] },
      // Comprada el 10/12: no cambia.
      { date: "2026-12-10", installments: [{ id: "b1", number: 1, period: "2026-12" }] },
    ];
    expect(planReassignment(card, edited, purchases, new Set())).toEqual([
      { installmentId: "a1", toPeriod: "2027-01" },
      { installmentId: "a2", toPeriod: "2027-02" },
    ]);
    expect(planReassignment(card, edited, purchases, new Set(["2026-12"]))).toEqual([
      { installmentId: "a2", toPeriod: "2027-02" },
    ]);
  });
});

describe("estado y pago de resúmenes", () => {
  const statement = (period: string, installmentsCents: number, paidCents = 0): StatementInput => {
    const dates = defaultStatementDates(card, period);
    return { ...dates, id: period, payDate: dates.dueDate, installmentsCents, chargesCents: 0, paidCents };
  };

  it("abierto → cerrado → pagado", () => {
    const inputs = [statement("2026-12", 5_000_000)];
    expect(computeStatements(inputs, "2026-12-25")[0]?.status).toBe("open");
    expect(computeStatements(inputs, "2026-12-26")[0]?.status).toBe("closed");
    expect(computeStatements([statement("2026-12", 5_000_000, 5_000_000)], "2026-12-28")[0]).toMatchObject({
      status: "paid",
      outstandingCents: 0,
    });
  });

  it("los otros cargos se suman al total", () => {
    const [state] = computeStatements(
      [{ ...statement("2026-12", 5_000_000), chargesCents: 120_000 }],
      "2026-12-28",
    );
    expect(state?.totalCents).toBe(5_120_000);
  });

  it("pago parcial: lo que falta aparece como saldo anterior en el siguiente", () => {
    const inputs = [statement("2026-12", 5_000_000, 3_000_000), statement("2027-01", 2_000_000)];

    // Antes del vencimiento sigue siendo deuda del resumen de diciembre.
    const before = computeStatements(inputs, "2027-01-05");
    expect(before[0]).toMatchObject({ status: "partial", outstandingCents: 2_000_000, carriedCents: 0 });
    expect(before[1]).toMatchObject({ previousBalanceCents: 0, totalCents: 2_000_000 });

    // Pasado el vencimiento, lo que falta pasa a enero como saldo anterior.
    const after = computeStatements(inputs, "2027-01-06");
    expect(after[0]).toMatchObject({ status: "partial", carriedCents: 2_000_000, outstandingCents: 0 });
    expect(after[1]).toMatchObject({
      previousBalanceCents: 2_000_000,
      totalCents: 4_000_000,
      outstandingCents: 4_000_000,
    });

    // En ningún momento la deuda total cuenta dos veces lo mismo.
    for (const states of [before, after]) {
      expect(states.reduce((sum, s) => sum + s.outstandingCents, 0)).toBe(4_000_000);
    }
  });

  it("un resumen impago y vencido pasa entero al siguiente", () => {
    const states = computeStatements(
      [statement("2026-12", 5_000_000), statement("2027-01", 0)],
      "2027-01-20",
    );
    expect(states[1]).toMatchObject({ previousBalanceCents: 5_000_000, status: "open" });
  });
});

describe("tarjeta de papá", () => {
  // Cierra el 20, vence el 3; le pago a papá el día 1.
  const dad: CardConfig = { closingDay: 20, dueDay: 3, agreedPaymentDay: 1 };
  const statement = (period: string, installmentsCents: number, paidCents = 0): StatementInput => {
    const dates = defaultStatementDates(dad, period);
    return {
      ...dates,
      id: period,
      payDate: statementPayDate(dad, dates),
      installmentsCents,
      chargesCents: 0,
      paidCents,
    };
  };

  it("usa el día acordado como fecha de pago", () => {
    expect(statementPayDate(dad, defaultStatementDates(dad, "2026-12"))).toBe("2027-01-01");
    expect(statementPayDate(card, defaultStatementDates(card, "2026-12"))).toBe("2027-01-05");
  });

  it("deuda total = resúmenes cerrados sin pagar + todas las cuotas futuras", () => {
    const today = "2026-12-22"; // el resumen de diciembre ya cerró
    const states = computeStatements(
      [statement("2026-12", 4_000_000), statement("2027-01", 1_000_000), statement("2027-02", 1_000_000)],
      today,
    );
    expect(cardDebtSummary(states, today)).toEqual({
      totalCents: 6_000_000,
      thisMonthCents: 0, // se paga el 01/01
      endsMonth: "2027-03",
    });
    expect(cardDebtSummary(states, "2027-01-01").thisMonthCents).toBe(4_000_000);
  });

  it("pagarle a papá baja la deuda total y el resumen queda pagado", () => {
    const today = "2026-12-22";
    const before = computeStatements(
      [statement("2026-12", 4_000_000), statement("2027-01", 1_000_000)],
      today,
    );
    const after = computeStatements(
      [statement("2026-12", 4_000_000, 4_000_000), statement("2027-01", 1_000_000)],
      today,
    );
    expect(cardDebtSummary(before, today).totalCents).toBe(5_000_000);
    expect(cardDebtSummary(after, today).totalCents).toBe(1_000_000);
    expect(after[0]?.status).toBe("paid");
  });
});

describe("consumo", () => {
  it("una compra en cuotas suma una sola cuota por mes y el pago del resumen no suma", () => {
    const plan = planPurchase(card, [], "2026-12-26", splitAmount(3_000_000, 3));
    const entries = [
      {
        kind: "expense",
        amountCents: 3_000_000,
        date: "2026-12-26",
        categoryId: "ropa",
        installments: plan,
      },
      { kind: "expense", amountCents: 500_000, date: "2026-12-10", categoryId: "super" },
      // Pago del resumen de enero: no es un gasto nuevo.
      { kind: "card_payment", amountCents: 1_000_000, date: "2027-02-05", categoryId: null },
    ];

    expect(consumptionForMonth(entries, "2026-12").totalCents).toBe(1_500_000);
    expect(consumptionForMonth(entries, "2027-01").totalCents).toBe(1_000_000);
    expect(consumptionForMonth(entries, "2027-02")).toEqual({
      totalCents: 1_000_000,
      byCategory: new Map([["ropa", 1_000_000]]),
    });
    expect(consumptionForMonth(entries, "2027-03").totalCents).toBe(0);
  });
});
