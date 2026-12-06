import { describe, expect, it } from "vitest";
import { formatLongDate, parseISODate, todayInBuenosAires, toISODate } from "./dates";

describe("todayInBuenosAires", () => {
  it("a las 02:00 UTC todavía es el día anterior en Argentina", () => {
    expect(todayInBuenosAires(new Date("2026-12-06T02:00:00Z"))).toBe("2026-12-05");
  });

  it("a las 03:00 UTC ya cambió el día en Argentina", () => {
    expect(todayInBuenosAires(new Date("2026-12-06T03:00:00Z"))).toBe("2026-12-06");
  });

  it("cruza bien el fin de año", () => {
    expect(todayInBuenosAires(new Date("2027-01-01T01:30:00Z"))).toBe("2026-12-31");
  });
});

describe("fechas ISO", () => {
  it("ida y vuelta sin correrse de día", () => {
    expect(toISODate(parseISODate("2027-02-28"))).toBe("2027-02-28");
  });

  it("formatea en español", () => {
    expect(formatLongDate("2026-12-05")).toBe("sábado 5 de diciembre");
  });
});

import { addDaysISO, addMonthsISO, formatDayLabel, isISODate, monthRange } from "./dates";

describe("meses y días", () => {
  it("suma días cruzando de mes y de año", () => {
    expect(addDaysISO("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysISO("2027-03-01", -1)).toBe("2027-02-28");
  });

  it("suma meses cruzando de año", () => {
    expect(addMonthsISO("2026-12", 1)).toBe("2027-01");
    expect(addMonthsISO("2027-01", -1)).toBe("2026-12");
    expect(addMonthsISO("2026-06", 6)).toBe("2026-12");
  });

  it("rango semiabierto del mes", () => {
    expect(monthRange("2026-12")).toEqual({ start: "2026-12-01", endExclusive: "2027-01-01" });
  });

  it("valida fechas reales", () => {
    expect(isISODate("2027-02-28")).toBe(true);
    expect(isISODate("2027-02-30")).toBe(false);
    expect(isISODate("hola")).toBe(false);
  });

  it("etiqueta Hoy y Ayer", () => {
    expect(formatDayLabel("2026-12-05", "2026-12-05")).toBe("Hoy");
    expect(formatDayLabel("2026-12-04", "2026-12-05")).toBe("Ayer");
    expect(formatDayLabel("2026-12-03", "2026-12-05")).toBe("jueves 3 de diciembre");
  });
});
