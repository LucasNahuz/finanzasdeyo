/** Monto en centavos de peso (entero). */
export type Cents = number;

const currency = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });
const currencyNoDecimals = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  maximumFractionDigits: 0,
});

/** "$ 2.500,50" */
export function formatMoney(cents: Cents): string {
  return currency.format(cents / 100);
}

/** Igual que formatMoney, pero sin ",00" cuando el monto es redondo. */
export function formatMoneyCompact(cents: Cents): string {
  return cents % 100 === 0 ? currencyNoDecimals.format(cents / 100) : formatMoney(cents);
}

/**
 * Convierte lo que tipea una persona a centavos. Acepta `2500`, `2.500`, `2.500,50`,
 * `2500,5`, `$ 2.500` y también `2500.50` (punto decimal con 1 o 2 dígitos).
 * Devuelve null si no es un monto válido.
 */
export function parseAmount(input: string): Cents | null {
  let text = input.replace(/[\s$]/g, "");
  if (text === "") return null;

  if (text.includes(",")) {
    // Con coma decimal, todos los puntos son separadores de miles.
    if (!/^\d{1,3}(\.\d{3})*,\d{0,2}$|^\d+,\d{0,2}$/.test(text)) return null;
    text = text.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(text)) {
    // "2.500" o "1.250.000": puntos de miles.
    text = text.replace(/\./g, "");
  } else if (!/^\d+(\.\d{1,2})?$/.test(text)) {
    return null;
  }

  const [whole = "0", fraction = ""] = text.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

/** Centavos a texto editable: 250050 → "2500,50", 250000 → "2500". */
export function centsToInput(cents: Cents): string {
  const whole = Math.trunc(cents / 100);
  const fraction = cents % 100;
  return fraction === 0 ? String(whole) : `${whole},${String(fraction).padStart(2, "0")}`;
}

/**
 * Formatea mientras se tipea: agrega puntos de miles sin tocar lo que viene
 * después de la coma. "2500" → "2.500", "2500,5" → "2.500,5".
 */
export function formatAmountTyping(raw: string): string {
  const [whole = "", ...rest] = raw.split(",");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return rest.length > 0 ? `${grouped},${rest.join("")}` : grouped;
}

/**
 * Aplica una tecla del teclado numérico al texto crudo del monto
 * (solo dígitos y una coma, sin puntos de miles).
 */
export function applyAmountKey(raw: string, key: string): string {
  if (key === "backspace") return raw.slice(0, -1);
  if (key === ",") {
    if (raw.includes(",")) return raw;
    return raw === "" ? "0," : `${raw},`;
  }
  if (!/^\d$/.test(key)) return raw;
  const [whole = "", fraction] = raw.split(",");
  if (fraction !== undefined) {
    return fraction.length >= 2 ? raw : raw + key;
  }
  if (whole.length >= 11) return raw; // tope: 99.999.999.999
  if (whole === "0") return key;
  return raw + key;
}

/** Monto abreviado para gráficos: "$ 810 mil", "$ 1,2 M". */
export function formatMoneyShort(cents: Cents): string {
  const pesos = Math.round(cents / 100);
  const abs = Math.abs(pesos);
  const sign = pesos < 0 ? "-" : "";
  if (abs >= 1_000_000) {
    return `${sign}$ ${(abs / 1_000_000).toLocaleString("es-AR", { maximumFractionDigits: 1 })} M`;
  }
  if (abs >= 1_000) return `${sign}$ ${Math.round(abs / 1_000)} mil`;
  return `${sign}$ ${abs}`;
}
