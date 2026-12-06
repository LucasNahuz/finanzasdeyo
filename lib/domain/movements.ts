import type { ISODate } from "./dates";

type MovementLike = { kind: string; amountCents: number; date: ISODate };

export type DayGroup<T> = { date: ISODate; items: T[]; expenseCents: number; incomeCents: number };

/** Agrupa por día manteniendo el orden en que vienen (más nuevo primero). */
export function groupByDay<T extends MovementLike>(movements: readonly T[]): DayGroup<T>[] {
  const groups: DayGroup<T>[] = [];
  for (const movement of movements) {
    let group = groups.at(-1);
    if (!group || group.date !== movement.date) {
      group = { date: movement.date, items: [], expenseCents: 0, incomeCents: 0 };
      groups.push(group);
    }
    group.items.push(movement);
    if (movement.kind === "expense") group.expenseCents += movement.amountCents;
    if (movement.kind === "income") group.incomeCents += movement.amountCents;
  }
  return groups;
}

/** Totales de gastos e ingresos cargados (por fecha del movimiento). */
export function sumByKind(movements: readonly MovementLike[]) {
  let expenseCents = 0;
  let incomeCents = 0;
  for (const movement of movements) {
    if (movement.kind === "expense") expenseCents += movement.amountCents;
    if (movement.kind === "income") incomeCents += movement.amountCents;
  }
  return { expenseCents, incomeCents };
}
