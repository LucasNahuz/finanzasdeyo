import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Check, Plus } from "lucide-react";
import { BudgetForm, GoalForm } from "@/components/budgets/budget-forms";
import { CardForm } from "@/components/cards/card-form";
import { OngoingForm } from "@/components/cards/statement-forms";
import { DebtForm, IncomeForm } from "@/components/debts/debt-forms";
import { BillForm } from "@/components/fixed/bill-forms";
import { PaymentMethodManager } from "@/components/settings/payment-method-manager";
import { Button, buttonVariants } from "@/components/ui/button";
import { completeOnboarding } from "@/lib/actions/fixed";
import { formatMoney } from "@/lib/domain/money";
import { getAppData } from "@/lib/queries/app-data";
import { getBills, getDebts, getIncome } from "@/lib/queries/fixed";
import { getPlanning } from "@/lib/queries/planning";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Primeros pasos" };

const STEPS = [
  { title: "Tu sueldo", intro: "Cuánto cobrás y qué día. Con esto calculo cuánto te queda libre." },
  {
    title: "Medios de pago y tarjetas",
    intro: "Tus cuentas, billeteras y tarjetas de crédito. Si usás la tarjeta de otra persona (por ejemplo, tu papá), cargala como «de otra persona».",
  },
  {
    title: "Cuotas que ya estás pagando",
    intro: "Compras en cuotas anteriores a hoy: cuánto pagás por cuota y por cuál vas.",
  },
  { title: "Gastos fijos", intro: "Lo que pagás todos los meses. Tocá los que tengas y completá el monto." },
  { title: "Deudas y préstamos", intro: "Préstamos en cuotas o plata que le debés a alguien." },
  {
    title: "Presupuestos y metas",
    intro: "Opcional: un tope mensual para las categorías donde querés controlarte y una meta de ahorro.",
  },
] as const;

const BILL_PRESETS = [
  { name: "Alquiler", categoryName: "Alquiler", rent: true },
  { name: "Expensas", categoryName: "Expensas" },
  { name: "Luz", categoryName: "Luz" },
  { name: "Gas", categoryName: "Gas" },
  { name: "Agua", categoryName: "Agua" },
  { name: "Internet", categoryName: "Internet" },
  { name: "Celular", categoryName: "Celular" },
];

export default function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  return (
    <Suspense fallback={<div className="h-60 animate-pulse rounded-xl bg-muted" aria-busy="true" />}>
      <Wizard searchParams={searchParams} />
    </Suspense>
  );
}

async function Wizard({ searchParams }: Pick<PageProps<"/onboarding">, "searchParams">) {
  const raw = (await searchParams).paso;
  const parsed = Number(Array.isArray(raw) ? raw[0] : raw);
  const step = Number.isInteger(parsed) && parsed >= 1 && parsed <= STEPS.length ? parsed : 1;
  const info = STEPS[step - 1] ?? STEPS[0];
  const last = step === STEPS.length;

  return (
    <div className="flex flex-col gap-5">
      <header>
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-medium text-muted-foreground">
            Paso {step} de {STEPS.length}
          </p>
          <form action={completeOnboarding}>
            <button type="submit" className="inline-flex min-h-11 items-center text-sm font-medium text-muted-foreground underline underline-offset-4">
              Saltar todo
            </button>
          </form>
        </div>
        <div className="mt-2 flex gap-1" aria-hidden>
          {STEPS.map((s, index) => (
            <span
              key={s.title}
              className={cn("h-1.5 flex-1 rounded-full", index < step ? "bg-primary" : "bg-muted")}
            />
          ))}
        </div>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">{info.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{info.intro}</p>
      </header>

      <StepBody step={step} />

      <footer className="flex items-center gap-3">
        {step > 1 ? (
          <Link
            href={`/onboarding?paso=${step - 1}`}
            className={cn(buttonVariants({ variant: "outline" }), "h-12 flex-1 text-base")}
          >
            Atrás
          </Link>
        ) : null}
        {last ? (
          <form action={completeOnboarding} className="flex-1">
            <Button type="submit" className="h-12 w-full text-base">
              Listo, empezar
            </Button>
          </form>
        ) : (
          <Link
            href={`/onboarding?paso=${step + 1}`}
            className={cn(buttonVariants(), "h-12 flex-1 text-base")}
          >
            Siguiente
          </Link>
        )}
      </footer>
      <p className="text-center text-sm text-muted-foreground">
        Podés saltear cualquier paso: todo se puede cargar después desde «Más».
      </p>
    </div>
  );
}

const addProps = { variant: "outline", className: "h-12 text-base" } as const;

function Done({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-2 px-3 py-3">
      <Check className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
      <span className="flex min-w-0 flex-1 items-baseline justify-between gap-2">{children}</span>
    </li>
  );
}

async function StepBody({ step }: { step: number }) {
  const app = await getAppData();
  const categories = app.categories.filter((c) => c.kind === "expense" && !c.archived);
  const methods = app.paymentMethods.filter((m) => !m.archived);
  const cards = app.cards.filter((card) => !card.archived);

  if (step === 1) {
    const { sources } = await getIncome();
    const salary = sources.find((s) => s.kind === "salary");
    return (
      <div className="flex flex-col gap-3">
        {salary?.amountCents ? (
          <ul className="overflow-hidden rounded-xl border">
            <Done>
              <span>Sueldo · día {salary.payDay}</span>
              <span className="font-medium tabular-nums">{formatMoney(salary.amountCents)}</span>
            </Done>
          </ul>
        ) : null}
        <IncomeForm
          sources={sources}
          trigger={salary ? "Editar sueldo" : "Cargar mi sueldo"}
          triggerProps={salary ? addProps : { className: "h-12 text-base" }}
        />
      </div>
    );
  }

  if (step === 2) {
    return (
      <div className="flex flex-col gap-5">
        <PaymentMethodManager methods={app.paymentMethods} />
        <section className="flex flex-col gap-3">
          <h2 className="px-1 text-sm font-medium text-muted-foreground">Tarjetas de crédito</h2>
          {cards.length > 0 ? (
            <ul className="divide-y overflow-hidden rounded-xl border">
              {cards.map((card) => (
                <Done key={card.id}>
                  <span className="truncate">{card.name}</span>
                  <span className="shrink-0 text-sm text-muted-foreground">
                    {card.holderType === "third_party" ? `De ${card.holderName}` : "Propia"} · cierra el{" "}
                    {card.closingDay}
                  </span>
                </Done>
              ))}
            </ul>
          ) : null}
          <CardForm
            trigger={
              <>
                <Plus aria-hidden />
                Agregar tarjeta
              </>
            }
            triggerProps={addProps}
          />
        </section>
      </div>
    );
  }

  if (step === 3) {
    if (cards.length === 0) {
      return (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          No cargaste tarjetas, así que no hay cuotas para agregar. Podés volver al paso anterior o
          seguir.
        </p>
      );
    }
    return (
      <ul className="flex flex-col gap-3">
        {cards.map((card) => (
          <li key={card.id} className="flex flex-col gap-3 rounded-xl border p-3">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-medium">{card.name}</span>
              <Link
                href={`/tarjetas/${card.id}`}
                className="inline-flex min-h-11 items-center text-sm font-medium text-muted-foreground underline underline-offset-4"
              >
                Ver lo cargado
              </Link>
            </div>
            <OngoingForm cardId={card.id} categories={categories} />
          </li>
        ))}
      </ul>
    );
  }

  if (step === 4) {
    const { bills } = await getBills();
    const names = new Set(bills.map((bill) => bill.name.toLowerCase()));
    const pending = BILL_PRESETS.filter((preset) => !names.has(preset.name.toLowerCase()));
    return (
      <div className="flex flex-col gap-4">
        {bills.length > 0 ? (
          <ul className="divide-y overflow-hidden rounded-xl border">
            {bills.map((bill) => (
              <Done key={bill.id}>
                <span className="truncate">
                  {bill.name} · día {bill.dueDay}
                </span>
                <span className="shrink-0 font-medium tabular-nums">
                  {formatMoney(bill.estimatedCents)}
                </span>
              </Done>
            ))}
          </ul>
        ) : null}
        {pending.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {pending.map((preset) => (
              <BillForm
                key={preset.name}
                preset={preset}
                categories={categories}
                methods={methods}
                trigger={
                  <>
                    <Plus aria-hidden />
                    {preset.name}
                  </>
                }
                triggerProps={{ variant: "outline", className: "h-11 rounded-full px-4" }}
              />
            ))}
          </div>
        ) : null}
        <BillForm
          categories={categories}
          methods={methods}
          trigger={
            <>
              <Plus aria-hidden />
              Otro gasto fijo
            </>
          }
          triggerProps={addProps}
        />
      </div>
    );
  }

  if (step === 6) {
    const { budgets, goals } = await getPlanning();
    const withBudget = new Set(budgets.budgets.map((b) => b.categoryId));
    const suggested = ["Súper", "Comida y delivery", "Salidas", "Transporte"];
    const free = categories.filter((c) => !withBudget.has(c.id));
    const activeGoals = goals.filter((goal) => !goal.archived);
    return (
      <div className="flex flex-col gap-4">
        {budgets.budgets.length + activeGoals.length > 0 ? (
          <ul className="divide-y overflow-hidden rounded-xl border">
            {budgets.budgets.map((budget) => (
              <Done key={budget.categoryId}>
                <span className="truncate">
                  {app.categories.find((c) => c.id === budget.categoryId)?.name ?? "Categoría"}
                </span>
                <span className="shrink-0 font-medium tabular-nums">
                  {formatMoney(budget.monthlyCents)} por mes
                </span>
              </Done>
            ))}
            {activeGoals.map((goal) => (
              <Done key={goal.id}>
                <span className="truncate">Meta · {goal.name}</span>
                <span className="shrink-0 font-medium tabular-nums">
                  {formatMoney(goal.input.targetCents)}
                </span>
              </Done>
            ))}
          </ul>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {free
            .filter((c) => suggested.includes(c.name))
            .map((category) => (
              <BudgetForm
                key={category.id}
                budget={{ categoryId: category.id, monthlyCents: 0, categoryName: category.name }}
                categories={[]}
                trigger={
                  <>
                    <Plus aria-hidden />
                    {category.name}
                  </>
                }
                triggerProps={{ variant: "outline", className: "h-11 rounded-full px-4" }}
              />
            ))}
        </div>
        {free.length > 0 ? (
          <BudgetForm
            categories={free}
            trigger={
              <>
                <Plus aria-hidden />
                Otro presupuesto
              </>
            }
            triggerProps={addProps}
          />
        ) : null}
        <GoalForm
          trigger={
            <>
              <Plus aria-hidden />
              Agregar meta de ahorro
            </>
          }
          triggerProps={addProps}
        />
      </div>
    );
  }

  const debts = (await getDebts()).filter((debt) => !debt.closed);
  return (
    <div className="flex flex-col gap-4">
      {debts.length > 0 ? (
        <ul className="divide-y overflow-hidden rounded-xl border">
          {debts.map((debt) => (
            <Done key={debt.id}>
              <span className="truncate">{debt.counterparty}</span>
              <span className="shrink-0 font-medium tabular-nums">
                {formatMoney(debt.summary.remainingCents)}
              </span>
            </Done>
          ))}
        </ul>
      ) : null}
      <DebtForm
        trigger={
          <>
            <Plus aria-hidden />
            Agregar deuda o préstamo
          </>
        }
        triggerProps={addProps}
      />
      <p className="text-sm text-muted-foreground">
        Lo que le debés a tu papá por su tarjeta no va acá: se calcula solo a partir de la tarjeta.
      </p>
    </div>
  );
}
