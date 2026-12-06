import { describe, expect, it } from "vitest";
import {
  applyAmountKey,
  centsToInput,
  formatAmountTyping,
  formatMoney,
  formatMoneyCompact,
  parseAmount,
} from "./money";

const nbsp = (s: string) => s.replace(/ /g, " ");

describe("parseAmount", () => {
  it.each([
    ["2500", 250000],
    ["2.500", 250000],
    ["2.500,50", 250050],
    ["2500,5", 250050],
    ["2500,", 250000],
    ["$ 2.500", 250000],
    ["1.250.000", 125000000],
    ["2500.50", 250050],
    ["0,05", 5],
    ["12.5", 1250],
  ])("%s → %i centavos", (input, cents) => {
    expect(parseAmount(input)).toBe(cents);
  });

  it.each(["", "abc", "2,5,0", "2.50.000", "1,234", "-5", "2.5000"])("rechaza %j", (input) => {
    expect(parseAmount(input)).toBeNull();
  });
});

describe("formato", () => {
  it("muestra pesos argentinos", () => {
    expect(nbsp(formatMoney(250050))).toBe("$ 2.500,50");
    expect(nbsp(formatMoney(3333334))).toBe("$ 33.333,34");
  });

  it("compacto sin decimales cuando es redondo", () => {
    expect(nbsp(formatMoneyCompact(250000))).toBe("$ 2.500");
    expect(nbsp(formatMoneyCompact(250050))).toBe("$ 2.500,50");
  });

  it("centsToInput es inverso de parseAmount", () => {
    for (const cents of [5, 100, 250000, 250050, 3333334]) {
      expect(parseAmount(centsToInput(cents))).toBe(cents);
    }
  });

  it("agrega puntos de miles mientras se tipea", () => {
    expect(formatAmountTyping("2500")).toBe("2.500");
    expect(formatAmountTyping("1250000,5")).toBe("1.250.000,5");
    expect(formatAmountTyping("")).toBe("");
  });
});

describe("applyAmountKey", () => {
  const type = (keys: string[]) => keys.reduce(applyAmountKey, "");

  it("arma el monto tecla por tecla", () => {
    expect(type(["2", "5", "0", "0"])).toBe("2500");
    expect(type(["2", "5", ",", "5", "0", "9"])).toBe("25,50");
  });

  it("no permite dos comas ni ceros a la izquierda", () => {
    expect(type([",", "5", ","])).toBe("0,5");
    expect(type(["0", "0", "7"])).toBe("7");
  });

  it("borra de a un caracter", () => {
    expect(type(["2", "5", ",", "backspace", "backspace"])).toBe("2");
  });
});
