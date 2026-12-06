import "server-only";
import { cache } from "react";
import type { RecentEntry } from "@/lib/domain/quick-add";
import { loadCards } from "@/lib/server/cards";
import { createClient } from "@/lib/supabase/server";
import type {
  CardInfo,
  Category,
  CategoryKind,
  PaymentMethod,
  PaymentMethodType,
} from "@/lib/types";

export type AppData = {
  /** Todas, incluidas las archivadas (hacen falta para mostrar movimientos viejos). */
  categories: Category[];
  paymentMethods: PaymentMethod[];
  /** Tarjetas de crédito, con sus resúmenes (para calcular cuándo vence una compra). */
  cards: CardInfo[];
  lastPaymentMethodId: string | null;
  onboardingCompleted: boolean;
  /** Últimos gastos e ingresos, del más nuevo al más viejo. */
  recent: RecentEntry[];
};

const EMPTY: AppData = {
  categories: [],
  paymentMethods: [],
  cards: [],
  lastPaymentMethodId: null,
  onboardingCompleted: true,
  recent: [],
};

/**
 * Datos base que usa casi toda la app (carga rápida, listas, filtros).
 * `cache` los deduplica dentro de un mismo request.
 */
export const getAppData = cache(async (): Promise<AppData> => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return EMPTY;

  let { data: settings } = await supabase
    .from("user_settings")
    .select("last_payment_method_id, onboarding_completed_at")
    .maybeSingle();

  if (!settings) {
    // Primera vez: crea ajustes, categorías precargadas y "Efectivo".
    const { error } = await supabase.rpc("bootstrap_user");
    if (error) throw new Error(`No se pudieron crear los datos iniciales: ${error.message}`);
    settings = { last_payment_method_id: null, onboarding_completed_at: null };
  }

  const [categories, paymentMethods, recent, cards] = await Promise.all([
    supabase
      .from("categories")
      .select("id, name, icon, color, kind, archived_at")
      .order("sort_order")
      .order("name"),
    supabase.from("payment_methods").select("id, name, type, archived_at").order("created_at"),
    supabase
      .from("transactions")
      .select("kind, amount_cents, category_id, payment_method_id, description")
      .in("kind", ["expense", "income"])
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(300),
    loadCards(supabase),
  ]);

  const failed = categories.error ?? paymentMethods.error ?? recent.error;
  if (failed) throw new Error(`No se pudieron cargar los datos: ${failed.message}`);

  return {
    categories: (categories.data ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      icon: c.icon,
      color: c.color,
      kind: c.kind as CategoryKind,
      archived: c.archived_at !== null,
    })),
    paymentMethods: (paymentMethods.data ?? []).map((m) => ({
      id: m.id,
      name: m.name,
      type: m.type as PaymentMethodType,
      archived: m.archived_at !== null,
    })),
    cards,
    lastPaymentMethodId: settings.last_payment_method_id,
    onboardingCompleted: settings.onboarding_completed_at !== null,
    recent: (recent.data ?? []).map((t) => ({
      kind: t.kind as "expense" | "income",
      amountCents: t.amount_cents,
      categoryId: t.category_id,
      paymentMethodId: t.payment_method_id,
      description: t.description,
    })),
  };
});
