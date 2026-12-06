import "server-only";
import { sendNotification, setVapidDetails } from "web-push";
import type { AppNotification } from "@/lib/domain/notifications";

/** Servicios de push conocidos: el servidor solo le habla a estos hosts. */
const PUSH_HOSTS = [
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
  "web.push.apple.com",
  "notify.windows.com",
  "push.services.mozilla.com",
];

export function isPushEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return (
      url.protocol === "https:" &&
      PUSH_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))
    );
  } catch {
    return false;
  }
}

export function pushConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

let ready = false;
function configure() {
  if (ready) return;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) throw new Error("Faltan las claves VAPID.");
  setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@example.com", publicKey, privateKey);
  ready = true;
}

export type StoredSubscription = { endpoint: string; p256dh: string; auth: string };

export type PushResult =
  | { status: "sent" }
  /** La suscripción ya no existe en el servicio de push: hay que borrarla y volver a suscribir. */
  | { status: "gone"; code: number | null }
  /** Falló por otro motivo (claves VAPID que no coinciden, servicio caído, etc.). */
  | { status: "failed"; code: number | null; reason: string };

export async function sendPush(
  subscription: StoredSubscription,
  notification: Pick<AppNotification, "title" | "body" | "url"> & { key?: string },
): Promise<PushResult> {
  if (!isPushEndpoint(subscription.endpoint)) return { status: "gone", code: null };
  try {
    configure();
    await sendNotification(
      { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
      JSON.stringify({
        title: notification.title,
        body: notification.body,
        url: notification.url,
        tag: notification.key,
      }),
      { TTL: 60 * 60 * 12, urgency: "normal" },
    );
    return { status: "sent" };
  } catch (error) {
    const code = (error as { statusCode?: number }).statusCode ?? null;
    if (code === 404 || code === 410) return { status: "gone", code };
    const reason =
      code === 401 || code === 403
        ? "las claves VAPID del servidor no coinciden con las de este dispositivo"
        : code === null
          ? "las claves VAPID del servidor no son válidas o no se pudo conectar"
          : "el servicio de notificaciones rechazó el envío";
    return { status: "failed", code, reason };
  }
}
