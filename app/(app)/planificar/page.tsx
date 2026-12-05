import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/layout/page-header";

export const metadata: Metadata = { title: "Planificar" };

export default function PlanificarPage() {
  return (
    <>
      <PageHeader title="Planificar" subtitle="Lo que vas a pagar el mes que viene" />
      <ComingSoon>
        Acá vas a ver tus ingresos, tus compromisos y cuánto te queda libre.
      </ComingSoon>
    </>
  );
}
