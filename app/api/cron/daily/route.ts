import { timingSafeEqual } from "node:crypto";
import { todayInBuenosAires } from "@/lib/domain/dates";
import { dailyNotifications } from "@/lib/domain/notifications";
import { loadPlanning } from "@/lib/server/planning";
import { pushConfigured, sendPush } from "@/lib/server/push";
import { createAdminClient, scopedToUser } from "@/lib/supabase/admin";

/** ¿El pedido trae el secreto del cron? (Vercel lo manda como "Authorization: Bearer ...".) */
function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Cron diario (12:00 UTC = 9:00 en Argentina). Calcula los avisos de cada
 * usuario con dispositivos suscriptos y los manda por Web Push.
 * De paso, consultar la base todos los días evita que Supabase pause el proyecto.
 */
export async function GET(request: Request) {
  if (!authorized(request)) return Response.json({ error: "No autorizado" }, { status: 401 });

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return Response.json({ error: "Falta SUPABASE_SERVICE_ROLE_KEY" }, { status: 500 });
  }
  const { data: subscriptions, error } = await admin
    .from("push_subscriptions")
    .select("user_id, endpoint, p256dh, auth");
  if (error) return Response.json({ error: "No se pudo leer la base" }, { status: 500 });
  if (!pushConfigured()) {
    return Response.json({ ok: true, users: 0, sent: 0, note: "Faltan las claves VAPID" });
  }

  const byUser = new Map<string, typeof subscriptions>();
  for (const subscription of subscriptions) {
    byUser.set(subscription.user_id, [...(byUser.get(subscription.user_id) ?? []), subscription]);
  }

  const today = todayInBuenosAires();
  let sent = 0;
  let failedUsers = 0;

  for (const [userId, devices] of byUser) {
    try {
      const supabase = scopedToUser(admin, userId);
      const [planning, categories] = await Promise.all([
        loadPlanning(supabase, today),
        supabase.from("categories").select("id, name"),
      ]);
      const names = new Map((categories.data ?? []).map((c) => [c.id, c.name]));
      const notifications = dailyNotifications({
        plan: planning.input,
        rents: planning.rents,
        budgets: planning.budgets.budgets.map((budget) => ({
          ...budget,
          name: names.get(budget.categoryId) ?? "una categoría",
        })),
      });
      if (notifications.length === 0) continue;

      // No repetir lo que ya se mandó (por si el cron corre dos veces).
      const { data: logged } = await supabase
        .from("notification_log")
        .select("key")
        .in("key", notifications.map((n) => n.key));
      const already = new Set((logged ?? []).map((row) => row.key));

      for (const notification of notifications) {
        if (already.has(notification.key)) continue;
        let delivered = false;
        for (const device of devices) {
          const result = await sendPush(device, notification);
          if (result.status === "sent") delivered = true;
          if (result.status === "gone") {
            await supabase.from("push_subscriptions").delete().eq("endpoint", device.endpoint);
          }
        }
        if (delivered) {
          sent += 1;
          await supabase.from("notification_log").insert({ key: notification.key });
        }
      }
    } catch (cause) {
      failedUsers += 1;
      console.error("Cron diario: falló un usuario", cause instanceof Error ? cause.message : cause);
    }
  }

  return Response.json({ ok: failedUsers === 0, users: byUser.size, sent, failedUsers });
}
