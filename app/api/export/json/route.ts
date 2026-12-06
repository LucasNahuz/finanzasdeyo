import { todayInBuenosAires } from "@/lib/domain/dates";

import { loadBackup } from "@/lib/server/export";
import { createClient } from "@/lib/supabase/server";

/** Descarga un backup completo en JSON. Requiere sesión; RLS limita los datos al usuario. */
export async function GET() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return new Response("No autorizado", { status: 401 });

  try {
    const body = JSON.stringify(await loadBackup(supabase), null, 2);
    const type = "application/json; charset=utf-8";
    const name = `finanzasdeyo-backup-${todayInBuenosAires()}.json`;
    return new Response(body, {
      headers: {
        "Content-Type": type,
        "Content-Disposition": `attachment; filename="${name}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return new Response("No se pudo generar el archivo. Probá de nuevo.", { status: 500 });
  }
}
