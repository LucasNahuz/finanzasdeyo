import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">No encontré esa página</h1>
      <p className="text-sm text-muted-foreground">
        Puede que el enlace esté viejo o que lo que buscabas se haya borrado.
      </p>
      <Link
        href="/"
        className="flex h-12 items-center rounded-lg bg-primary px-6 text-base font-medium text-primary-foreground"
      >
        Ir al inicio
      </Link>
    </main>
  );
}
