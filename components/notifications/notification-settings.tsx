"use client";

import { useEffect, useState, useTransition } from "react";
import { BellOff, BellRing, Share, SquarePlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  deletePushSubscription,
  savePushSubscription,
  sendTestNotification,
} from "@/lib/actions/notifications";

type Status =
  | "loading"
  | "unsupported"
  | "ios-install" // iPhone/iPad sin la app en la pantalla de inicio
  | "not-configured" // falta la clave VAPID pública
  | "denied"
  | "off"
  | "on";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = window.atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const output = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
  return output;
}

async function detect(vapidKey: string | undefined): Promise<Status> {
  const isIOS =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.userAgent.includes("Mac") && navigator.maxTouchPoints > 1);
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (isIOS && !standalone) return "ios-install";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return "unsupported";
  }
  if (!vapidKey) return "not-configured";
  if (Notification.permission === "denied") return "denied";
  const registration = await navigator.serviceWorker.getRegistration("/");
  const subscription = await registration?.pushManager.getSubscription();
  return subscription && Notification.permission === "granted" ? "on" : "off";
}

export function NotificationSettings() {
  const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const [status, setStatus] = useState<Status>("loading");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;
    detect(vapidKey)
      .catch(() => "unsupported" as const)
      .then((next) => {
        if (!cancelled) setStatus(next);
      });
    return () => {
      cancelled = true;
    };
  }, [vapidKey]);

  /**
   * Suscribe este dispositivo desde cero y lo guarda en el servidor. Siempre
   * descarta la suscripción anterior: si quedó hecha con otra clave, no sirve.
   */
  async function subscribeFresh(): Promise<string | null> {
    await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
    const registration = await navigator.serviceWorker.ready;
    const previous = await registration.pushManager.getSubscription();
    if (previous) {
      await deletePushSubscription(previous.endpoint);
      await previous.unsubscribe();
    }
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidKey ?? ""),
    });
    const json = subscription.toJSON();
    const result = await savePushSubscription({
      endpoint: subscription.endpoint,
      keys: { p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "" },
      userAgent: navigator.userAgent.slice(0, 300),
    });
    if (!result.ok) {
      await subscription.unsubscribe();
      return result.error;
    }
    return null;
  }

  function enable() {
    startTransition(async () => {
      try {
        // El permiso se pide recién acá, cuando tocás el botón.
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          setStatus(permission === "denied" ? "denied" : "off");
          return;
        }
        const error = await subscribeFresh();
        if (error) {
          setStatus("off");
          toast.error(error);
          return;
        }
        setStatus("on");
        toast.success("Notificaciones activadas");
      } catch {
        setStatus("off");
        toast.error("No se pudieron activar las notificaciones en este dispositivo.");
      }
    });
  }

  function disable() {
    startTransition(async () => {
      try {
        const registration = await navigator.serviceWorker.getRegistration("/");
        const subscription = await registration?.pushManager.getSubscription();
        if (subscription) {
          await deletePushSubscription(subscription.endpoint);
          await subscription.unsubscribe();
        }
        setStatus("off");
        toast("Notificaciones desactivadas en este dispositivo");
      } catch {
        toast.error("No se pudieron desactivar.");
      }
    });
  }

  function test() {
    startTransition(async () => {
      try {
        let result = await sendTestNotification();
        // Si el servidor no tenía este dispositivo (o su suscripción no servía),
        // lo vuelvo a suscribir y pruebo una vez más.
        if (!result.ok && result.resubscribe) {
          const error = await subscribeFresh();
          if (error) {
            toast.error(error);
            return;
          }
          result = await sendTestNotification();
        }
        if (result.ok) toast.success("Te mandé una notificación de prueba");
        else toast.error(result.error, { duration: 10000 });
      } catch {
        toast.error("No se pudo mandar la prueba. Revisá la conexión y probá de nuevo.");
      }
    });
  }

  if (status === "loading") {
    return <div className="h-32 animate-pulse rounded-xl bg-muted" aria-busy="true" />;
  }

  if (status === "ios-install") {
    return (
      <section className="flex flex-col gap-3 rounded-xl border p-4">
        <h2 className="font-semibold">Primero agregá la app a tu pantalla de inicio</h2>
        <p className="text-sm text-muted-foreground">
          En iPhone y iPad las notificaciones solo funcionan con la app instalada. Es un minuto:
        </p>
        <ol className="flex flex-col gap-3 text-sm">
          <li className="flex gap-3">
            <Share className="mt-0.5 size-5 shrink-0" aria-hidden />
            <span>
              1. Abrí esta página en <strong>Safari</strong> y tocá el botón <strong>Compartir</strong>{" "}
              (el cuadrado con la flecha hacia arriba).
            </span>
          </li>
          <li className="flex gap-3">
            <SquarePlus className="mt-0.5 size-5 shrink-0" aria-hidden />
            <span>
              2. Bajá y elegí <strong>Agregar a inicio</strong>, y después <strong>Agregar</strong>.
            </span>
          </li>
          <li className="flex gap-3">
            <BellRing className="mt-0.5 size-5 shrink-0" aria-hidden />
            <span>
              3. Abrí la app desde el ícono nuevo, iniciá sesión y volvé a{" "}
              <strong>Más → Notificaciones</strong> para activarlas.
            </span>
          </li>
        </ol>
      </section>
    );
  }

  if (status === "unsupported") {
    return (
      <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
        Este navegador no soporta notificaciones push. Probá con Chrome, Edge, Firefox o Safari
        actualizados.
      </p>
    );
  }

  if (status === "not-configured") {
    return (
      <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
        Falta configurar las claves de notificaciones en el servidor (la variable{" "}
        <code>NEXT_PUBLIC_VAPID_PUBLIC_KEY</code> en Vercel) y volver a desplegar.
      </p>
    );
  }

  if (status === "denied") {
    return (
      <section className="flex flex-col gap-2 rounded-xl border p-4">
        <h2 className="flex items-center gap-2 font-semibold">
          <BellOff className="size-5" aria-hidden />
          Las notificaciones están bloqueadas
        </h2>
        <p className="text-sm text-muted-foreground">
          Las bloqueaste para esta app. Para volver a permitirlas, entrá a los ajustes del
          navegador o del sistema (Notificaciones → Finanzas de yo), habilitalas y recargá esta
          pantalla.
        </p>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-3 rounded-xl border p-4">
      <h2 className="flex items-center gap-2 font-semibold">
        {status === "on" ? (
          <BellRing className="size-5 text-emerald-600 dark:text-emerald-400" aria-hidden />
        ) : (
          <BellOff className="size-5" aria-hidden />
        )}
        {status === "on" ? "Activadas en este dispositivo" : "Desactivadas en este dispositivo"}
      </h2>
      {status === "on" ? (
        <div className="flex flex-col gap-2">
          <Button type="button" className="h-12 text-base" disabled={pending} onClick={test}>
            Mandar una de prueba
          </Button>
          <Button type="button" variant="outline" className="h-12 text-base" disabled={pending} onClick={disable}>
            Desactivar
          </Button>
        </div>
      ) : (
        <Button type="button" className="h-12 text-base" disabled={pending} onClick={enable}>
          Activar notificaciones
        </Button>
      )}
      <p className="text-sm text-muted-foreground">
        Se activan por dispositivo: si usás el celu y la compu, activalas en los dos.
      </p>
    </section>
  );
}
