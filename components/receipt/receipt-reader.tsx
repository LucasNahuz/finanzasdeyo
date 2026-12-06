"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FileUp, LoaderCircle, ScanLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { readReceiptFile } from "@/lib/client/read-receipt";
import { formatShortDate, todayInBuenosAires } from "@/lib/domain/dates";
import { formatMoney } from "@/lib/domain/money";
import { parseReceipt, type Receipt } from "@/lib/domain/receipt";

type State =
  | { step: "idle" }
  | { step: "reading" }
  | { step: "done"; receipt: Receipt }
  | { step: "error" };

const SHARED_CACHE = "compartido";
const SHARED_FILE = "/__compartido/archivo";
const SHARED_TEXT = "/__compartido/texto";

/** Toma (y borra) lo que dejó el service worker al compartir desde otra app. */
async function takeShared(): Promise<{ file: Blob | null; text: string | null }> {
  if (!("caches" in window)) return { file: null, text: null };
  const cache = await caches.open(SHARED_CACHE);
  const [file, text] = await Promise.all([cache.match(SHARED_FILE), cache.match(SHARED_TEXT)]);
  const result = { file: file ? await file.blob() : null, text: text ? await text.text() : null };
  await Promise.all([cache.delete(SHARED_FILE), cache.delete(SHARED_TEXT)]);
  return result;
}

/**
 * Lee un comprobante de transferencia (compartido desde otra app o elegido a mano) y avisa
 * lo que encontró. No guarda nada: quien lo usa decide qué hacer con los datos.
 */
export function ReceiptReader({
  missedShare = false,
  onReceipt,
}: {
  /** Se compartió algo pero no llegó (el service worker todavía no estaba activo). */
  missedShare?: boolean;
  onReceipt: (receipt: Receipt) => void;
}) {
  const [state, setState] = useState<State>({ step: "idle" });
  const input = useRef<HTMLInputElement>(null);

  const finish = useCallback(
    (receipt: Receipt) => {
      setState({ step: "done", receipt });
      onReceipt(receipt);
    },
    [onReceipt],
  );

  const read = useCallback(
    async (file: Blob) => {
      setState({ step: "reading" });
      try {
        finish(await readReceiptFile(file, todayInBuenosAires()));
      } catch {
        setState({ step: "error" });
      }
    },
    [finish],
  );

  // Al entrar: si hay algo recién compartido, se lee solo.
  useEffect(() => {
    let cancelled = false;
    void takeShared()
      .then(({ file, text }) => {
        if (cancelled) return;
        if (file) void read(file);
        else if (text) finish(parseReceipt(text, todayInBuenosAires()));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [read, finish]);

  const receipt = state.step === "done" ? state.receipt : null;
  const found = receipt && receipt.amountCents !== null;

  return (
    <div className="flex flex-col gap-4">
      {state.step === "reading" ? (
        <div role="status" className="flex items-center gap-3 rounded-xl border bg-card p-4">
          <LoaderCircle className="size-5 animate-spin text-primary" aria-hidden />
          <div>
            <p className="font-medium">Leyendo el comprobante…</p>
            <p className="text-sm text-muted-foreground">
              Puede tardar unos segundos. La imagen no sale de tu celular.
            </p>
          </div>
        </div>
      ) : null}

      {receipt ? (
        <section className="rounded-xl border bg-card p-4" aria-live="polite">
          <h2 className="font-medium">
            {found ? "Esto leí del comprobante" : "No pude leer el monto"}
          </h2>
          {found ? (
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              <dt className="text-muted-foreground">Monto</dt>
              <dd className="font-semibold tabular-nums">{formatMoney(receipt.amountCents ?? 0)}</dd>
              {receipt.date ? (
                <>
                  <dt className="text-muted-foreground">Fecha</dt>
                  <dd>{formatShortDate(receipt.date)}</dd>
                </>
              ) : null}
              {receipt.counterpart ? (
                <>
                  <dt className="text-muted-foreground">Para</dt>
                  <dd>{receipt.counterpart}</dd>
                </>
              ) : null}
              {receipt.source ? (
                <>
                  <dt className="text-muted-foreground">Desde</dt>
                  <dd>{receipt.source}</dd>
                </>
              ) : null}
            </dl>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">
              Podés cargar el gasto igual y escribir el monto a mano, o probar con otra imagen.
            </p>
          )}
          <Button className="mt-4 h-12 w-full text-base" onClick={() => onReceipt(receipt)}>
            {found ? "Revisar y guardar" : "Cargar a mano"}
          </Button>
          {found ? (
            <p className="mt-2 text-xs text-muted-foreground">
              Revisá que el monto esté bien antes de guardar: la lectura puede fallar.
            </p>
          ) : null}
        </section>
      ) : null}

      {state.step === "error" ? (
        <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
          No pude leer ese archivo. Probá con una captura o el PDF del comprobante.
        </p>
      ) : null}

      {missedShare && state.step === "idle" ? (
        <p role="alert" className="rounded-xl border bg-muted p-4 text-sm">
          No llegó el comprobante que compartiste. Volvé a compartirlo ahora, o elegilo acá abajo.
        </p>
      ) : null}

      <input
        ref={input}
        type="file"
        accept="image/*,application/pdf"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void read(file);
        }}
      />
      <Button
        variant={receipt ? "outline" : "default"}
        className="h-12 text-base"
        disabled={state.step === "reading"}
        onClick={() => input.current?.click()}
      >
        <FileUp aria-hidden />
        {receipt ? "Elegir otro comprobante" : "Elegir un comprobante"}
      </Button>

      <div className="flex gap-3 rounded-xl bg-muted p-4 text-sm text-muted-foreground">
        <ScanLine className="mt-0.5 size-5 shrink-0" aria-hidden />
        <p>
          Más rápido: después de transferir, tocá <strong className="text-foreground">Compartir</strong>{" "}
          en el comprobante y elegí <strong className="text-foreground">finanzasDeYo</strong>. Funciona
          con Mercado Pago, Personal Pay y Banco Macro, con la app instalada en el celular.
        </p>
      </div>
    </div>
  );
}
