import { BottomNav } from "@/components/layout/bottom-nav";
import { QuickAddProvider } from "@/components/quick-add/quick-add-provider";
import { getAppData } from "@/lib/queries/app-data";

export default function AppLayout({ children }: LayoutProps<"/">) {
  // Sin await: la promesa viaja al cliente y se resuelve dentro del sheet (con Suspense),
  // así la navegación inferior no espera a la base.
  const dataPromise = getAppData();

  return (
    <QuickAddProvider dataPromise={dataPromise}>
      <main className="mx-auto w-full max-w-xl flex-1 px-4 pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-[calc(env(safe-area-inset-bottom)+6.5rem)]">
        {children}
      </main>
      <BottomNav />
    </QuickAddProvider>
  );
}
