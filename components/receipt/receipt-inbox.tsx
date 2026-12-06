"use client";

import { useCallback } from "react";
import { useQuickAdd } from "@/components/quick-add/quick-add-provider";
import type { Receipt } from "@/lib/domain/receipt";
import { ReceiptReader } from "./receipt-reader";

/** Lector de comprobantes conectado a la carga rápida: lo leído se abre como gasto para revisar. */
export function ReceiptInbox({ missedShare }: { missedShare: boolean }) {
  const { openNew } = useQuickAdd();
  const onReceipt = useCallback(
    (receipt: Receipt) =>
      openNew({
        amountCents: receipt.amountCents,
        date: receipt.date,
        description: receipt.counterpart ? `Transferencia a ${receipt.counterpart}` : null,
        methodHint: receipt.source,
      }),
    [openNew],
  );
  return <ReceiptReader missedShare={missedShare} onReceipt={onReceipt} />;
}
