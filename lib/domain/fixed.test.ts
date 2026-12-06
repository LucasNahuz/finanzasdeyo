import { describe, expect, it } from "vitest";
import {
  addMonthsToDate,
  adjustmentPercent,
  billOccurrences,
  billOccursIn,
  contractEndDate,
  nextAdjustmentDate,
  occurrenceStatus,
} from "./bills";
import { debtInstallmentsDueIn, debtSummary, firstMonthFor, type DebtInput } from "./debts";
import { expectedIncome, type IncomeSource } from "./income";

describe("gastos fijos", () => {
  it("mensual: vence todos los meses desde el primero", () => {
    const bill = { frequency: "monthly" as const, anchorMonth: "2026-12", dueDay: 10 };
    expect(billOccursIn(bill, "2026-11")).toBe(false);
    expect(billOccurrences(bill, "2026-11", "2027-02")).toEqual([
      { period: "2026-12", dueDate: "2026-12-10" },
      { period: "2027-01", dueDate: "2027-01-10" },
      { period: "2027-02", dueDate: "2027-02-10" },
    ]);
  });

  it("bimestral y anual", () => {
    const gas = { frequency: "bimonthly" as const, anchorMonth: "2026-12", dueDay: 31 };
    expect(billOccurrences(gas, "2026-12", "2027-04").map((o) => o.dueDate)).toEqual([
      "2026-12-31",
      "2027-02-28", // el 31 no existe en febrero
      "2027-04-30",
    ]);
    const seguro = { frequency: "yearly" as const, anchorMonth: "2026-03", dueDay: 15 };
    expect(billOccurrences(seguro, "2026-01", "2027-12").map((o) => o.period)).toEqual([
      "2026-03",
      "2027-03",
    ]);
  });

  it("estado del mes: pendiente, vencido, pagado", () => {
    const base = { dueDate: "2026-12-10", skipped: false, paid: false };
    expect(occurrenceStatus(base, "2026-12-10")).toBe("pending");
    expect(occurrenceStatus(base, "2026-12-11")).toBe("overdue");
    expect(occurrenceStatus({ ...base, paid: true }, "2026-12-20")).toBe("paid");
    expect(occurrenceStatus({ ...base, skipped: true }, "2026-12-20")).toBe("skipped");
  });
});

describe("alquiler", () => {
  it("calcula el % de aumento del ajuste", () => {
    expect(adjustmentPercent(40_000_000, 55_400_000)).toBe(38.5);
    expect(adjustmentPercent(40_000_000, 40_000_000)).toBe(0);
  });

  it("fin de contrato y próximos ajustes", () => {
    expect(contractEndDate("2026-08-01", 24)).toBe("2028-07-31");
    expect(nextAdjustmentDate("2026-08-01", 3, "2026-12-06")).toBe("2027-02-01");
    expect(nextAdjustmentDate("2026-08-01", 3, "2026-08-15")).toBe("2026-11-01");
    expect(addMonthsToDate("2026-08-31", 6)).toBe("2027-02-28");
  });
});

describe("deudas y préstamos", () => {
  const loan = (payments: number): DebtInput => ({
    totalCents: null,
    plan: {
      installmentCents: 8_500_000,
      installmentsCount: 12,
      installmentsPaidBefore: 4, // la próxima a pagar es la 5
      dueDay: 10,
      firstMonth: firstMonthFor("2026-12-06", 10, 5),
    },
    payments: Array.from({ length: payments }, () => ({ amountCents: 8_500_000 })),
  });

  it("ubica la cuota actual en el próximo vencimiento", () => {
    expect(firstMonthFor("2026-12-06", 10, 5)).toBe("2026-08"); // la 5 vence el 10/12
    expect(firstMonthFor("2026-12-11", 10, 5)).toBe("2026-09"); // el 10 ya pasó: vence el 10/01
  });

  it("saldo pendiente, progreso y próxima cuota", () => {
    expect(debtSummary(loan(0))).toMatchObject({
      totalCents: 102_000_000,
      remainingCents: 68_000_000,
      installmentsPaid: 4,
      next: { number: 5, dueDate: "2026-12-10", amountCents: 8_500_000 },
      endsMonth: "2027-07",
    });
    expect(debtSummary(loan(0)).progress).toBeCloseTo(4 / 12);
  });

  it("registrar un pago avanza una cuota", () => {
    const summary = debtSummary(loan(1));
    expect(summary.installmentsPaid).toBe(5);
    expect(summary.remainingCents).toBe(59_500_000);
    expect(summary.next).toMatchObject({ number: 6, dueDate: "2027-01-10" });
  });

  it("préstamo terminado", () => {
    expect(debtSummary(loan(8))).toMatchObject({ remainingCents: 0, progress: 1, next: null, endsMonth: null });
  });

  it("cuotas que vencen en un mes (para planificar)", () => {
    expect(debtInstallmentsDueIn(loan(0), "2027-01")).toEqual([
      { number: 6, dueDate: "2027-01-10", amountCents: 8_500_000 },
    ]);
    expect(debtInstallmentsDueIn(loan(0), "2027-08")).toEqual([]);
    // Si ya pagué la de enero por adelantado, no vuelve a aparecer.
    expect(debtInstallmentsDueIn(loan(2), "2027-01")).toEqual([]);
  });

  it("deuda con una persona sin plan: baja con cada pago", () => {
    const debt: DebtInput = {
      totalCents: 30_000_000,
      plan: null,
      payments: [{ amountCents: 10_000_000 }, { amountCents: 5_000_000 }],
    };
    expect(debtSummary(debt)).toMatchObject({
      paidCents: 15_000_000,
      remainingCents: 15_000_000,
      progress: 0.5,
      next: null,
    });
  });
});

describe("ingresos esperados", () => {
  const sources: IncomeSource[] = [
    { id: "s", kind: "salary", name: "Sueldo", amountCents: 150_000_000, payDay: 31, active: true },
    { id: "a", kind: "aguinaldo", name: "Aguinaldo", amountCents: null, payDay: null, active: true },
  ];

  it("un mes común: solo el sueldo, el día de cobro (o el último del mes)", () => {
    expect(expectedIncome(sources, "2027-02")).toEqual([
      { sourceId: "s", kind: "salary", name: "Sueldo", date: "2027-02-28", amountCents: 150_000_000 },
    ]);
  });

  it("junio y diciembre suman el aguinaldo: por defecto, el 50% del sueldo", () => {
    expect(expectedIncome(sources, "2026-12").map((i) => [i.kind, i.date, i.amountCents])).toEqual([
      ["aguinaldo", "2026-12-18", 75_000_000],
      ["salary", "2026-12-31", 150_000_000],
    ]);
    expect(expectedIncome(sources, "2027-06").find((i) => i.kind === "aguinaldo")?.date).toBe(
      "2027-06-30",
    );
  });

  it("aguinaldo con monto estimado configurado", () => {
    const custom = sources.map((s) => (s.kind === "aguinaldo" ? { ...s, amountCents: 90_000_000 } : s));
    expect(expectedIncome(custom, "2026-12")[0]?.amountCents).toBe(90_000_000);
  });
});
