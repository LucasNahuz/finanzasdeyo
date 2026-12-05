import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "./server";

/** Devuelve el usuario autenticado (JWT verificado) o redirige al login. */
export async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) redirect("/login");
  return { id: claims.sub, email: (claims.email as string | undefined) ?? "" };
}
