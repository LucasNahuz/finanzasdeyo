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
