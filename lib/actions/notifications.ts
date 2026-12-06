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

/** Manda una notificación de prueba a todos tus dispositivos suscriptos. */
export async function sendTestNotification(): Promise<ActionResult<{ sent: number }>> {
  if (!pushConfigured()) {
    return { ok: false, error: "Faltan las claves VAPID en el servidor (variables de entorno)." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.from("push_subscriptions").select("endpoint, p256dh, auth");
  if (error) return { ok: false, error: "No se pudieron leer tus dispositivos." };
  if (!data || data.length === 0) return { ok: false, error: "No hay ningún dispositivo suscripto." };

  let sent = 0;
  for (const subscription of data) {
    const result = await sendPush(subscription, {
      title: "Finanzas de yo",
      body: "¡Las notificaciones funcionan! Así te voy a avisar de los vencimientos.",
      url: "/",
      key: "test",
    });
    if (result === "sent") sent += 1;
    if (result === "gone") await supabase.from("push_subscriptions").delete().eq("endpoint", subscription.endpoint);
  }
  if (sent === 0) return { ok: false, error: "No se pudo enviar. Desactivá y volvé a activar las notificaciones." };
  return { ok: true, sent };
}
