"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarRange, House, List, Menu, Plus, type LucideIcon } from "lucide-react";
import { useQuickAdd } from "@/components/quick-add/quick-add-provider";
import { cn } from "@/lib/utils";

type Item = { href: string; label: string; icon: LucideIcon };

const left: Item[] = [
  { href: "/", label: "Inicio", icon: House },
  { href: "/movimientos", label: "Movimientos", icon: List },
];
const right: Item[] = [
  { href: "/planificar", label: "Planificar", icon: CalendarRange },
  { href: "/mas", label: "Más", icon: Menu },
];

/**
 * En rutas dinámicas (ej. /tarjetas/[id]) el pathname se conoce recién en el request,
 * así que va detrás de Suspense: mientras tanto se muestra la barra sin pestaña activa.
 */
export function BottomNav() {
  return (
    <Suspense fallback={<NavBar pathname="" />}>
      <NavBarWithPathname />
    </Suspense>
  );
}

function NavBarWithPathname() {
  return <NavBar pathname={usePathname()} />;
}

function NavBar({ pathname }: { pathname: string }) {
  const { openNew } = useQuickAdd();

  const renderItem = ({ href, label, icon: Icon }: Item) => {
    const active = href === "/" ? pathname === "/" : pathname.startsWith(href) || (href === "/mas" && /^\/(ajustes|tarjetas|fijos|deudas|presupuestos|onboarding)/.test(pathname));
    return (
      <li key={href} className="flex-1">
        <Link
          href={href}
          aria-current={active ? "page" : undefined}
          className={cn(
            "relative flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors",
            active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {active ? (
            <span
              aria-hidden
              className="absolute top-0 h-1 w-8 rounded-b-full bg-primary dark:bg-highlight"
            />
          ) : null}
          <Icon className="size-5" strokeWidth={active ? 2.5 : 2} aria-hidden />
          {label}
        </Link>
      </li>
    );
  };

  return (
    <nav
      aria-label="Navegación principal"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
    >
      <ul className="mx-auto flex max-w-xl items-center">
        {left.map(renderItem)}
        <li className="flex flex-1 justify-center">
          <button
            type="button"
            aria-label="Cargar un gasto"
            onClick={() => openNew()}
            className="-mt-6 flex size-14 items-center justify-center rounded-full bg-highlight text-highlight-foreground shadow-lg ring-1 ring-highlight-foreground/15 transition-transform active:scale-95"
          >
            <Plus className="size-7" aria-hidden />
          </button>
        </li>
        {right.map(renderItem)}
      </ul>
    </nav>
  );
}
