import { Suspense } from "react";
import { ComingSoon, PageHeader } from "@/components/layout/page-header";
import { formatLongDate, todayInBuenosAires } from "@/lib/domain/dates";
import { redirect } from "next/navigation";
import { getAppData } from "@/lib/queries/app-data";
import { requireUser } from "@/lib/supabase/auth";

export default function HomePage() {
  return (
    <>
      <Suspense fallback={<PageHeader title="Inicio" />}>
        <Header />
      </Suspense>
      <ComingSoon>
        Acá vas a ver cuánto tenés disponible este mes, cuánto podés gastar por día y tus
        próximos vencimientos.
      </ComingSoon>
    </>
  );
}

async function Header() {
  await requireUser();
  // Primera vez: te llevo al asistente de carga inicial (se puede saltear).
  if (!(await getAppData()).onboardingCompleted) redirect("/onboarding");
  return <PageHeader title="Inicio" subtitle={formatLongDate(todayInBuenosAires())} />;
}
