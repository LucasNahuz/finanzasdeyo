import { addDaysISO, type ISODate } from "./dates";

export type SampleMovement = {
  kind: "expense" | "income";
  amountCents: number;
  date: ISODate;
  category: string; // nombre de la categoría precargada
  method: "Efectivo" | "Mercado Pago" | "Banco";
  description: string | null;
};

type Template = Omit<SampleMovement, "date" | "kind"> & { kind?: "income" };

// Patrón que se repite cada 7 días hacia atrás. daysAgo relativo al inicio de cada semana.
const WEEKLY: Array<[daysAgo: number, template: Template]> = [
  [0, { amountCents: 350000, category: "Salidas", method: "Mercado Pago", description: "Café" }],
  [0, { amountCents: 110000, category: "Transporte", method: "Mercado Pago", description: "Subte" }],
  [1, { amountCents: 4850000, category: "Súper", method: "Banco", description: "Coto" }],
  [1, { amountCents: 110000, category: "Transporte", method: "Mercado Pago", description: "Subte" }],
  [2, { amountCents: 1890000, category: "Comida y delivery", method: "Mercado Pago", description: "PedidosYa" }],
  [3, { amountCents: 350000, category: "Salidas", method: "Mercado Pago", description: "Café" }],
  [3, { amountCents: 620000, category: "Súper", method: "Efectivo", description: "Verdulería" }],
  [4, { amountCents: 110000, category: "Transporte", method: "Mercado Pago", description: "Subte" }],
  [5, { amountCents: 2700000, category: "Salidas", method: "Banco", description: "Cena con amigos" }],
  [6, { amountCents: 890000, category: "Farmacia", method: "Efectivo", description: null }],
];

const ONE_OFF: Array<[daysAgo: number, template: Template]> = [
  [2, { amountCents: 1299900, category: "Suscripciones", method: "Banco", description: "Spotify" }],
  [4, { amountCents: 6500000, category: "Hogar", method: "Banco", description: "Sartén y ollas" }],
  [9, { amountCents: 3200000, category: "Internet", method: "Banco", description: "Fibertel" }],
  [12, { amountCents: 4200000, category: "Ropa", method: "Mercado Pago", description: "Zapatillas (seña)" }],
  [16, { amountCents: 2450000, category: "Luz", method: "Banco", description: "Edesur" }],
  [20, { amountCents: 1500000, category: "Regalos", method: "Efectivo", description: "Cumple de Sofi" }],
  [6, { kind: "income", amountCents: 145000000, category: "Sueldo", method: "Banco", description: "Sueldo" }],
  [18, { kind: "income", amountCents: 8000000, category: "Otros ingresos", method: "Mercado Pago", description: "Venta de monitor" }],
];

/** Movimientos de ejemplo de las últimas `weeks` semanas, terminando en `today`. */
export function buildSampleMovements(today: ISODate, weeks = 5): SampleMovement[] {
  const result: SampleMovement[] = [];
  const push = (daysAgo: number, { kind, ...rest }: Template) =>
    result.push({ kind: kind ?? "expense", date: addDaysISO(today, -daysAgo), ...rest });

  for (let week = 0; week < weeks; week++) {
    for (const [daysAgo, template] of WEEKLY) push(week * 7 + daysAgo, template);
  }
  for (const [daysAgo, template] of ONE_OFF) push(daysAgo, template);
  return result.sort((a, b) => b.date.localeCompare(a.date));
}

export const SAMPLE_CARDS = [
  { name: "Visa", holderType: "own", holderName: null, closingDay: 25, dueDay: 5, agreedPaymentDay: null, limitCents: 150000000, color: "blue" },
  { name: "Visa de Papá", holderType: "third_party", holderName: "Papá", closingDay: 20, dueDay: 3, agreedPaymentDay: 1, limitCents: null, color: "emerald" },
] as const;

/** Compras con tarjeta de ejemplo. `count` > 1 = en cuotas. */
export const SAMPLE_CARD_PURCHASES = [
  { card: "Visa", daysAgo: 3, totalCents: 12000000, count: 3, category: "Ropa", description: "Zapatillas" },
  { card: "Visa", daysAgo: 8, totalCents: 5600000, count: 1, category: "Súper", description: "Coto" },
  { card: "Visa", daysAgo: 36, totalCents: 9000000, count: 6, category: "Hogar", description: "Auriculares" },
  { card: "Visa", daysAgo: 41, totalCents: 1800000, count: 1, category: "Farmacia", description: "Farmacity" },
  { card: "Visa de Papá", daysAgo: 5, totalCents: 24000000, count: 6, category: "Otros", description: "Pasajes" },
  { card: "Visa de Papá", daysAgo: 38, totalCents: 3500000, count: 1, category: "Regalos", description: "Regalo de mamá" },
] as const;

/** Cuotas en curso de ejemplo ("próxima 4 de 12"). */
export const SAMPLE_ONGOING = [
  { card: "Visa de Papá", description: "Heladera", category: "Hogar", installmentCents: 4500000, nextNumber: 4, totalCount: 12 },
] as const;
