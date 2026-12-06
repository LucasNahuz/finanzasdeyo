import Link from "next/link";
import { ChevronLeft } from "lucide-react";

export function PageHeader({
  title,
  subtitle,
  backHref,
}: {
  title: string;
  subtitle?: string;
  backHref?: string;
}) {
  return (
    <header className="mb-6">
      {backHref ? (
        <Link
          href={backHref}
          className="-ml-2 mb-1 inline-flex h-9 items-center gap-1 rounded-full px-2 text-sm font-medium text-muted-foreground active:bg-muted"
        >
          <ChevronLeft className="size-4" aria-hidden />
          Volver
        </Link>
      ) : null}
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {subtitle ? <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p> : null}
    </header>
  );
}

export function ComingSoon({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
      {children}
    </div>
  );
}
