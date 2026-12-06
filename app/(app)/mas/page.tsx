import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import {
  ChevronRight,
  CreditCard,
  Banknote,
  Bell,
  CalendarDays,
  Database,
  HandCoins,
  ListChecks,
  PiggyBank,
  Repeat,
  ScanLine,
  LogOut,
  Tags,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { logout } from "@/lib/actions/auth";
import { requireUser } from "@/lib/supabase/auth";

export const metadata: Metadata = { title: "Más" };

type Item = { href: string; label: string; detail: string; icon: LucideIcon };

const sections: Item[] = [
  { href: "/tarjetas", label: "Tarjetas", detail: "Resúmenes, cuotas y pagos", icon: CreditCard },
  { href: "/fijos", label: "Gastos fijos", detail: "Alquiler, servicios y suscripciones", icon: Repeat },
  { href: "/presupuestos", label: "Presupuestos y metas", detail: "Topes por categoría y ahorro", icon: PiggyBank },
  { href: "/compartir", label: "Cargar desde comprobante", detail: "Leer una transferencia y cargarla como gasto", icon: ScanLine },
  { href: "/calendario", label: "Calendario", detail: "Vencimientos y cobros del mes", icon: CalendarDays },
  { href: "/deudas", label: "Deudas", detail: "Préstamos y lo que le debés a alguien", icon: HandCoins },
];

const links: Item[] = [
  { href: "/ajustes/ingresos", label: "Ingresos", detail: "Sueldo, aguinaldo y cobros del mes", icon: Banknote },
  { href: "/ajustes/categorias", label: "Categorías", detail: "Crear, editar y archivar", icon: Tags },
  { href: "/ajustes/medios", label: "Medios de pago", detail: "Efectivo, cuentas y billeteras", icon: Wallet },
  { href: "/ajustes/notificaciones", label: "Notificaciones", detail: "Avisos de vencimientos en este dispositivo", icon: Bell },
  { href: "/onboarding", label: "Asistente de carga inicial", detail: "Repasar los primeros pasos", icon: ListChecks },
  { href: "/ajustes/datos", label: "Datos", detail: "Exportar, backup y borrar todo", icon: Database },
];

export default function MasPage() {
  return (
    <>
      <PageHeader title="Más" />
      <div className="flex flex-col gap-6">
        <LinkList items={sections} />
        <LinkList title="Ajustes" items={links} />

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

function LinkList({ title, items }: { title?: string; items: Item[] }) {
  return (
    <section aria-label={title ?? "Secciones"}>
      {title ? (
        <h2 className="mb-2 px-1 text-sm font-medium text-muted-foreground">{title}</h2>
      ) : null}
      <ul className="divide-y overflow-hidden rounded-xl border">
        {items.map(({ href, label, detail, icon: Icon }) => (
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
  );
}

async function UserEmail() {
  const user = await requireUser();
  return <span className="font-medium text-foreground">{user.email}</span>;
}
