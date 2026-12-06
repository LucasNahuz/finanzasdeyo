import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "finanzasDeYo",
    short_name: "finanzasDeYo",
    description: "Mis finanzas personales: gastos, tarjetas y planificación del mes.",
    lang: "es-AR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#1f0b3d",
    theme_color: "#1f0b3d",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-1024.png", sizes: "1024x1024", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon-maskable-1024.png", sizes: "1024x1024", type: "image/png", purpose: "maskable" },
    ],
    // Aparecer en "Compartir" de Android: el comprobante llega al service worker (public/sw.js),
    // que lo guarda en el dispositivo y abre /compartir para leerlo.
    share_target: {
      action: "/compartir-recibir",
      method: "POST",
      enctype: "multipart/form-data",
      params: {
        title: "title",
        text: "text",
        url: "url",
        files: [{ name: "comprobante", accept: ["image/*", "application/pdf"] }],
      },
    },
    shortcuts: [
      { name: "Planificar", url: "/planificar" },
      { name: "Movimientos", url: "/movimientos" },
    ],
  };
}
