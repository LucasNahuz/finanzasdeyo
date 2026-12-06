import { RegisterServiceWorker } from "@/components/register-service-worker";
import { BottomNav } from "@/components/layout/bottom-nav";
import { QuickAddProvider } from "@/components/quick-add/quick-add-provider";
import { getAppData } from "@/lib/queries/app-data";

export default function AppLayout({ children }: LayoutProps<"/">) {
  // Sin await: la promesa viaja al cliente y se resuelve dentro del sheet (con Suspense),
  // así la navegación inferior no espera a la base.
  const dataPromise = getAppData();

  return (
    <QuickAddProvider dataPromise={dataPromise}>
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-3 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        Saltar al contenido
      </a>
      <main
        id="contenido"
        tabIndex={-1}
        className="outline-none mx-auto w-full max-w-xl flex-1 px-4 pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-[calc(env(safe-area-inset-bottom)+6.5rem)]"
      >
        {children}
      </main>
      <BottomNav />
      <RegisterServiceWorker />
    </QuickAddProvider>
  );
}
