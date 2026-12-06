"use client";

import { useEffect } from "react";

/**
 * Registra el service worker al abrir la app. Hace falta para recibir comprobantes desde
 * "Compartir" de otras apps (y es el mismo que usan las notificaciones).
 */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      // Sin service worker la app funciona igual; solo no aparece en "Compartir".
    });
  }, []);
  return null;
}
