import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { PaymentMethodManager } from "@/components/settings/payment-method-manager";
import { getAppData } from "@/lib/queries/app-data";

export const metadata: Metadata = { title: "Medios de pago" };

export default function MediosPage() {
  return (
    <>
      <PageHeader title="Medios de pago" backHref="/mas" />
      <Suspense fallback={<div className="h-40 animate-pulse rounded-xl bg-muted" aria-busy="true" />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const { paymentMethods } = await getAppData();
  return <PaymentMethodManager methods={paymentMethods} />;
}
