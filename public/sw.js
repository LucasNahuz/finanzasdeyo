// Service worker de finanzasDeYo: notificaciones push y recepción de comprobantes
// compartidos desde otras apps (sin modo offline).

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "finanzasDeYo", {
      body: data.body || "",
      icon: "/icon-192.png",
      badge: "/badge-96.png",
      tag: data.tag,
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // Solo rutas propias: nunca abre una dirección externa que venga en el mensaje.
  const raw = (event.notification.data && event.notification.data.url) || "/";
  const path = typeof raw === "string" && raw.startsWith("/") && !raw.startsWith("//") ? raw : "/";
  const target = new URL(path, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const client of windows) {
        if ("focus" in client) {
          if ("navigate" in client) client.navigate(target);
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});

// "Compartir" desde otra app (ver share_target en el manifest): el comprobante se guarda
// en este dispositivo y se abre /compartir, que lo lee. No se sube a ningún servidor.
// Es el único pedido que se intercepta; todo lo demás sigue de largo a la red.
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "POST") return;
  if (new URL(event.request.url).pathname !== "/compartir-recibir") return;
  event.respondWith(
    (async () => {
      let received = "0";
      try {
        const form = await event.request.formData();
        const cache = await caches.open("compartido");
        await cache.delete("/__compartido/archivo");
        await cache.delete("/__compartido/texto");
        const file = form.getAll("comprobante").find((item) => item instanceof File && item.size > 0);
        if (file) {
          await cache.put(
            "/__compartido/archivo",
            new Response(file, { headers: { "Content-Type": file.type || "application/octet-stream" } }),
          );
        }
        const text = ["title", "text", "url"]
          .map((key) => form.get(key))
          .filter((value) => typeof value === "string" && value)
          .join("\n");
        if (text) await cache.put("/__compartido/texto", new Response(text));
        if (file || text) received = "1";
      } catch {
        // Si algo falla, la pantalla avisa y ofrece elegir el archivo a mano.
      }
      return Response.redirect("/compartir?recibido=" + received, 303);
    })(),
  );
});
