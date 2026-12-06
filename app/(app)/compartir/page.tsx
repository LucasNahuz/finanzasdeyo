import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { ReceiptInbox } from "@/components/receipt/receipt-inbox";

export const metadata: Metadata = { title: "Cargar desde comprobante" };

export default function CompartirPage({ searchParams }: PageProps<"/compartir">) {
  return (
    <>
      <PageHeader
        title="Cargar desde comprobante"
        subtitle="Leo el monto, la fecha y el destinatario; vos revisás y guardás."
        backHref="/mas"
      />
      <Suspense fallback={<ReceiptInbox missedShare={false} />}>
        <Inbox searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Inbox({ searchParams }: Pick<PageProps<"/compartir">, "searchParams">) {
  const { recibido } = await searchParams;
  return <ReceiptInbox missedShare={recibido === "0"} />;
}
