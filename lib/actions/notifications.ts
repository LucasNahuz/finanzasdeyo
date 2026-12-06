"use server";

import { z } from "zod";
import { isPushEndpoint, pushConfigured, sendPush } from "@/lib/server/push";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";

const subscriptionSchema = z.object({
  endpoint: z.url().max(2000).refine(isPushEndpoint, "Servicio de notificaciones no reconocido"),
  keys: z.object({ p256dh: z.string().min(1).max(300), auth: z.string().min(1).max(100) }),
  userAgent: z.string().max(300).optional(),
});
export type PushSubscriptionInput = z.input<typeof subscriptionSchema>;

/** Guarda (o actualiza) la suscripción de este dispositivo. */
export async function savePushSubscription(input: PushSubscriptionInput): Promise<ActionResult> {
  const parsed = subscriptionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "No se pudo activar en este navegador." };
  const supabase = await createClient();
  const { error } = await supabase.from("push_subscriptions").upsert(
    {
      endpoint: parsed.data.endpoint,
      p256dh: parsed.data.keys.p256dh,
      auth: parsed.data.keys.auth,
      user_agent: parsed.data.userAgent ?? null,
    },
    { onConflict: "endpoint" },
  );
  if (error) return { ok: false, error: "No se pudo guardar la suscripción." };
  return { ok: true };
}

export async function deletePushSubscription(endpoint: string): Promise<ActionResult> {
  if (typeof endpoint !== "string" || endpoint.length > 2000) return { ok: false, error: "No se pudo desactivar." };
  const supabase = await createClient();
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  if (error) return { ok: false, error: "No se pudo desactivar." };
  return { ok: true };
}

export type TestResult = ActionResult<{ sent: number }> & {
  /** true = este dispositivo tiene que volver a suscribirse (el cliente lo hace solo). */
  resubscribe?: boolean;
};

/** Manda una notificación de prueba a todos tus dispositivos suscriptos. */
export async function sendTestNotification(): Promise<TestResult> {
  if (!pushConfigured()) {
    return { ok: false, error: "Faltan las claves VAPID en el servidor (variables de entorno)." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.from("push_subscriptions").select("endpoint, p256dh, auth");
  if (error) return { ok: false, error: "No se pudieron leer tus dispositivos." };
  if (!data || data.length === 0) {
    return { ok: false, error: "Este dispositivo no estaba registrado.", resubscribe: true };
  }

  let sent = 0;
  let gone = 0;
  let failure: string | null = null;
  for (const subscription of data) {
    const result = await sendPush(subscription, {
      title: "Finanzas de yo",
      body: "¡Las notificaciones funcionan! Así te voy a avisar de los vencimientos.",
      url: "/",
      key: "test",
    });
    if (result.status === "sent") sent += 1;
    if (result.status === "gone") {
      gone += 1;
      await supabase.from("push_subscriptions").delete().eq("endpoint", subscription.endpoint);
    }
    if (result.status === "failed") {
      failure = `No se pudo enviar: ${result.reason}${result.code ? ` (código ${result.code})` : ""}.`;
    }
  }
  if (sent > 0) return { ok: true, sent };
  if (failure) return { ok: false, error: failure, resubscribe: true };
  return { ok: false, error: "La suscripción de este dispositivo había vencido.", resubscribe: gone > 0 };
}
