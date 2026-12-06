import { todayInBuenosAires } from "@/lib/domain/dates";
import { movementsToCsv } from "@/lib/domain/export";
import { loadAllMovements } from "@/lib/server/export";
import { createClient } from "@/lib/supabase/server";

/** Descarga todos los movimientos en CSV. Requiere sesión; RLS limita los datos al usuario. */
export async function GET() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return new Response("No autorizado", { status: 401 });

  try {
    const body = movementsToCsv(await loadAllMovements(supabase));
    const type = "text/csv; charset=utf-8";
    const name = `movimientos-${todayInBuenosAires()}.csv`;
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
