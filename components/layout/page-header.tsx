import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { Isotype, Logo } from "@/components/brand/logo";

export function PageHeader({
  title,
  subtitle,
  backHref,
  brand = "isotype",
}: {
  title: string;
  subtitle?: string;
  backHref?: string;
  /** "logo": logo completo arriba del título (Inicio). "isotype": isotipo FY al costado del título. */
  brand?: "logo" | "isotype";
}) {
  return (
    <header className="mb-6">
      {brand === "logo" ? <Logo height={34} priority className="mb-5" /> : null}
      {backHref ? (
        <Link
          href={backHref}
          className="-ml-2 mb-1 inline-flex h-11 items-center gap-1 rounded-full px-2 text-sm font-medium text-muted-foreground active:bg-muted"
        >
          <ChevronLeft className="size-4" aria-hidden />
          Volver
        </Link>
      ) : null}
      <div className="flex items-center justify-between gap-3">
        <h1 className="min-w-0 text-2xl font-semibold tracking-tight">{title}</h1>
        {brand === "isotype" ? <Isotype height={26} /> : null}
      </div>
      {subtitle ? <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p> : null}
    </header>
  );
}
