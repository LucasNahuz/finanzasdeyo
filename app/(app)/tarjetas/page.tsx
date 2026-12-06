import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { ChevronRight, Plus } from "lucide-react";
import { CARD_COLORS, CardForm } from "@/components/cards/card-form";
import { PageHeader } from "@/components/layout/page-header";
import { formatShortDate } from "@/lib/domain/dates";
import { formatMoney } from "@/lib/domain/money";
import { getLedgers, type CardLedger } from "@/lib/queries/cards";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Tarjetas" };

export default function TarjetasPage() {
  return (
    <>
      <PageHeader title="Tarjetas" backHref="/mas" />
      <Suspense fallback={<div className="h-40 animate-pulse rounded-xl bg-muted" aria-busy="true" />}>
        <Cards />
      </Suspense>
    </>
  );
}

async function Cards() {
  const { today, ledgers } = await getLedgers();
  const active = ledgers.filter((ledger) => !ledger.card.archived);
  const archived = ledgers.filter((ledger) => ledger.card.archived);
  const year = today.slice(0, 4);

  return (
    <div className="flex flex-col gap-4">
      {active.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          Todavía no cargaste ninguna tarjeta. Agregá la tuya y, si usás la de otra persona (por
          ejemplo, la de tu papá), agregala también.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {active.map((ledger) => (
            <li key={ledger.card.id}>
              <CardSummary ledger={ledger} year={year} />
            </li>
          ))}
        </ul>
      )}

      <CardForm
        trigger={
          <>
            <Plus aria-hidden />
            Agregar tarjeta
          </>
        }
        triggerProps={{ variant: "outline", className: "h-12 text-base" }}
      />

      {archived.length > 0 ? (
        <section>
          <h2 className="mb-2 px-1 text-sm font-medium text-muted-foreground">Archivadas</h2>
          <ul className="divide-y overflow-hidden rounded-xl border">
            {archived.map(({ card }) => (
              <li key={card.id}>
                <Link
                  href={`/tarjetas/${card.id}`}
                  className="flex items-center justify-between px-3 py-3 text-muted-foreground active:bg-muted"
                >
                  {card.name}
                  <ChevronRight className="size-5" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function CardSummary({ ledger, year }: { ledger: CardLedger; year: string }) {
  const { card, due, open } = ledger;
  return (
    <Link
      href={`/tarjetas/${card.id}`}
      className="flex overflow-hidden rounded-xl border transition-colors active:bg-muted"
    >
      <span className={cn("w-2 shrink-0", CARD_COLORS[card.color] ?? CARD_COLORS.slate)} aria-hidden />
      <span className="flex min-w-0 flex-1 flex-col gap-2 p-3">
        <span className="flex items-center justify-between gap-2">
          <span className="truncate text-base font-semibold">{card.name}</span>
          {card.holderType === "third_party" ? (
            <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
              De {card.holderName}
            </span>
          ) : null}
        </span>

        {due ? (
          <span className="flex items-baseline justify-between gap-2">
            <span className="text-sm text-muted-foreground">
              {card.holderType === "third_party" ? "Le pagás el " : "Vence el "}
              {formatShortDate(due.payDate, year)}
            </span>
            <span className="text-lg font-semibold tabular-nums">
              {formatMoney(due.outstandingCents)}
            </span>
          </span>
        ) : (
          <span className="text-sm text-muted-foreground">No hay nada para pagar ahora.</span>
        )}
        {due && due.previousBalanceCents > 0 ? (
          <span className="text-sm font-medium text-red-600 dark:text-red-400">
            Incluye {formatMoney(due.previousBalanceCents)} de saldo anterior
          </span>
        ) : null}

        {open ? (
          <span className="flex items-baseline justify-between gap-2 border-t pt-2 text-sm">
            <span className="text-muted-foreground">
              Resumen abierto · cierra el {formatShortDate(open.closingDate, year)}
            </span>
            <span className="font-medium tabular-nums">{formatMoney(open.totalCents)}</span>
          </span>
        ) : null}
        {open && open.previousBalanceCents > 0 ? (
          <span className="text-sm font-medium text-red-600 dark:text-red-400">
            Arrastra {formatMoney(open.previousBalanceCents)} de saldo anterior
          </span>
        ) : null}
      </span>
    </Link>
  );
}
