import { todayInBuenosAires } from "@/lib/domain/dates";
import { loadAllMovements } from "@/lib/server/export";
import { movementsToXlsx } from "@/lib/server/export-xlsx";
import { createClient } from "@/lib/supabase/server";

/** Descarga todos los movimientos como planilla de Excel. Requiere sesión; RLS limita los datos al usuario. */
export async function GET() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return new Response("No autorizado", { status: 401 });

  try {
    const today = todayInBuenosAires();
    const body = await movementsToXlsx(await loadAllMovements(supabase), today);
    return new Response(body, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="finanzasdeyo-movimientos-${today}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return new Response("No se pudo generar el archivo. Probá de nuevo.", { status: 500 });
  }
}
