import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Supabase } from "@/lib/server/cards";
import type { Database } from "@/lib/supabase/database.types";
import { supabaseUrl } from "@/lib/supabase/env";

/**
 * Cliente con la clave secreta (service_role): saltea RLS. Solo para el cron,
 * que corre sin sesión. Nunca se importa desde código de cliente.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Falta la variable de entorno SUPABASE_SERVICE_ROLE_KEY.");
  return createClient<Database>(supabaseUrl(), key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

type Admin = ReturnType<typeof createAdminClient>;
type Row = Record<string, unknown>;

/**
 * Como la service_role no pasa por RLS, este envoltorio hace a mano lo que RLS
 * hace con una sesión: toda lectura, modificación o borrado se filtra por
 * `user_id`, y toda fila nueva se guarda con ese `user_id`. Así el cron puede
 * reutilizar los mismos cargadores que usa la app, de a un usuario por vez.
 */
export function scopedToUser(admin: Admin, userId: string): Supabase {
  const withUser = (rows: Row | Row[]) =>
    Array.isArray(rows)
      ? rows.map((row) => ({ ...row, user_id: userId }))
      : { ...rows, user_id: userId };

  const scoped = {
    from(table: string) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const builder = admin.from(table as never) as any;
      return {
        select: (...args: unknown[]) => builder.select(...args).eq("user_id", userId),
        insert: (rows: Row | Row[], options?: unknown) => builder.insert(withUser(rows), options),
        upsert: (rows: Row | Row[], options?: unknown) => builder.upsert(withUser(rows), options),
        update: (values: Row, options?: unknown) => builder.update(values, options).eq("user_id", userId),
        delete: (options?: unknown) => builder.delete(options).eq("user_id", userId),
      };
    },
    rpc() {
      // Las funciones de la base usan auth.uid(), que acá no existe.
      throw new Error("Las funciones RPC no están disponibles sin sesión.");
    },
  };
  return scoped as unknown as Supabase;
}
