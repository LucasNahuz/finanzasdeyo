import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/layout/page-header";

export const metadata: Metadata = { title: "Movimientos" };

export default function MovimientosPage() {
  return (
    <>
      <PageHeader title="Movimientos" />
      <ComingSoon>Todavía no hay movimientos. La lista llega en la próxima fase.</ComingSoon>
    </>
  );
}
