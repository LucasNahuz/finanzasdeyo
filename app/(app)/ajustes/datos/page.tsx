import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { DataActions } from "@/components/settings/data-actions";

export const metadata: Metadata = { title: "Datos" };

export default function DatosPage() {
  return (
    <>
      <PageHeader title="Datos" backHref="/mas" />
      <DataActions />
    </>
  );
}
