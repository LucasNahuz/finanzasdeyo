// Sugerencias de la carga rápida, calculadas sobre los movimientos recientes.
// Todo puro: recibe datos planos y devuelve datos planos.

export type RecentEntry = {
  kind: "expense" | "income";
  amountCents: number;
  categoryId: string | null;
  paymentMethodId: string | null;
  description: string | null;
};

export type Frequent = {
  key: string;
  description: string;
  amountCents: number;
  categoryId: string;
  paymentMethodId: string | null;
  count: number;
};

export type DescriptionSuggestion = {
  description: string;
  categoryId: string | null;
  count: number;
};

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase();

/** Ordena las categorías por cantidad de usos recientes; a igual uso, respeta el orden original. */
export function rankByUse<T extends { id: string }>(
  categories: readonly T[],
  recent: readonly RecentEntry[],
): T[] {
  const uses = new Map<string, number>();
  for (const entry of recent) {
    if (entry.categoryId) uses.set(entry.categoryId, (uses.get(entry.categoryId) ?? 0) + 1);
  }
  return categories
    .map((category, index) => ({ category, index, uses: uses.get(category.id) ?? 0 }))
    .sort((a, b) => b.uses - a.uses || a.index - b.index)
    .map((entry) => entry.category);
}

/**
 * Gastos más repetidos: misma descripción, mismo monto y misma categoría,
 * cargados al menos `minCount` veces. `recent` viene del más nuevo al más viejo,
 * así que el medio de pago sugerido es el del uso más reciente.
 */
export function frequentExpenses(
  recent: readonly RecentEntry[],
  limit = 6,
  minCount = 2,
): Frequent[] {
  const groups = new Map<string, Frequent>();
  for (const entry of recent) {
    if (entry.kind !== "expense" || !entry.categoryId) continue;
    const description = entry.description?.trim();
    if (!description) continue;
    const key = `${normalize(description)}|${entry.amountCents}|${entry.categoryId}`;
    const group = groups.get(key);
    if (group) {
      group.count += 1;
    } else {
      groups.set(key, {
        key,
        description,
        amountCents: entry.amountCents,
        categoryId: entry.categoryId,
        paymentMethodId: entry.paymentMethodId,
        count: 1,
      });
    }
  }
  return [...groups.values()]
    .filter((group) => group.count >= minCount)
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

/**
 * Autocompletado de descripciones: las que empiezan con lo tipeado van primero,
 * después las que lo contienen. Cada una trae su categoría más usada.
 */
export function suggestDescriptions(
  recent: readonly RecentEntry[],
  query: string,
  kind: "expense" | "income",
  limit = 4,
): DescriptionSuggestion[] {
  const q = normalize(query);
  if (q === "") return [];

  const groups = new Map<
    string,
    { description: string; count: number; categories: Map<string, number> }
  >();
  for (const entry of recent) {
    if (entry.kind !== kind) continue;
    const description = entry.description?.trim();
    if (!description) continue;
    const key = normalize(description);
    if (!key.includes(q) || key === q) continue;
    let group = groups.get(key);
    if (!group) {
      group = { description, count: 0, categories: new Map() };
      groups.set(key, group);
    }
    group.count += 1;
    if (entry.categoryId) {
      group.categories.set(entry.categoryId, (group.categories.get(entry.categoryId) ?? 0) + 1);
    }
  }

  return [...groups.entries()]
    .map(([key, group]) => ({
      startsWith: key.startsWith(q),
      description: group.description,
      count: group.count,
      categoryId:
        [...group.categories.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
    }))
    .sort((a, b) => Number(b.startsWith) - Number(a.startsWith) || b.count - a.count)
    .slice(0, limit)
    .map(({ description, categoryId, count }) => ({ description, categoryId, count }));
}
