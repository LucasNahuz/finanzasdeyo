import { NextResponse, type NextRequest } from "next/server";

/**
 * Respaldo de "Compartir": normalmente este pedido lo atiende el service worker en el celu.
 * Si llega hasta acá es porque todavía no estaba activo; no se guarda nada del archivo,
 * solo se abre la pantalla, que explica cómo seguir.
 */
export function POST(request: NextRequest) {
  return NextResponse.redirect(new URL("/compartir?recibido=0", request.url), 303);
}
