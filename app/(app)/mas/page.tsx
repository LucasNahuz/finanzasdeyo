import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { ChevronRight, Database, LogOut, Tags, Wallet, type LucideIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { logout } from "@/lib/actions/auth";
import { requireUser } from "@/lib/supabase/auth";

export const metadata: Metadata = { title: "Más" };

const links: Array<{ href: string; label: string; detail: string; icon: LucideIcon }> = [
  { href: "/ajustes/categorias", label: "Categorías", detail: "Crear, editar y archivar", icon: Tags },
  { href: "/ajustes/medios", label: "Medios de pago", detail: "Efectivo, cuentas y billeteras", icon: Wallet },
  { href: "/ajustes/datos", label: "Datos", detail: "Datos de ejemplo y borrar todo", icon: Database },
];

export default function MasPage() {
  return (
    <>
      <PageHeader title="Más" />
      <div className="flex flex-col gap-6">
        <section aria-label="Ajustes">
          <h2 className="mb-2 px-1 text-sm font-medium text-muted-foreground">Ajustes</h2>
          <ul className="divide-y overflow-hidden rounded-xl border">
            {links.map(({ href, label, detail, icon: Icon }) => (
              <li key={href}>
                <Link href={href} className="flex items-center gap-3 px-3 py-3 active:bg-muted">
                  <span className="flex size-10 items-center justify-center rounded-full bg-muted">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{label}</span>
                    <span className="block text-sm text-muted-foreground">{detail}</span>
                  </span>
                  <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="flex flex-col gap-3">
          <p className="px-1 text-sm text-muted-foreground">
            Sesión iniciada como{" "}
            <Suspense fallback="…">
              <UserEmail />
            </Suspense>
          </p>
          <form action={logout}>
            <Button type="submit" variant="outline" className="h-12 w-full text-base">
              <LogOut className="size-4" aria-hidden />
              Cerrar sesión
            </Button>
          </form>
        </section>
      </div>
    </>
  );
}

async function UserEmail() {
  const user = await requireUser();
  return <span className="font-medium text-foreground">{user.email}</span>;
}
