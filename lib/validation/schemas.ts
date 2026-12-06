import { z } from "zod";
import { isISODate } from "@/lib/domain/dates";

const MAX_CENTS = 99_999_999_999_00;

export const transactionInputSchema = z
  .object({
    kind: z.enum(["expense", "income"]),
    amountCents: z
      .number()
      .int()
      .positive("El monto tiene que ser mayor a cero")
      .max(MAX_CENTS, "El monto es demasiado grande"),
    date: z.string().refine(isISODate, "La fecha no es válida"),
    categoryId: z.uuid().nullable(),
    paymentMethodId: z.uuid().nullable(),
    description: z
      .string()
      .trim()
      .max(140, "La descripción es muy larga")
      .transform((value) => (value === "" ? null : value))
      .nullable(),
    /** Solo compras con tarjeta de crédito. */
    installments: z
      .object({
        count: z.number().int().min(1).max(60),
        /** "total": el monto es el total; "installment": el monto es el valor de cada cuota. */
        mode: z.enum(["total", "installment"]),
      })
      .optional(),
  })
  .refine((value) => value.kind !== "expense" || value.categoryId !== null, {
    message: "Elegí una categoría",
    path: ["categoryId"],
  });

export type TransactionInput = z.input<typeof transactionInputSchema>;

export const categoryInputSchema = z.object({
  name: z.string().trim().min(1, "Poné un nombre").max(40, "El nombre es muy largo"),
  icon: z.string().min(1).max(40),
  color: z.string().min(1).max(20),
  kind: z.enum(["expense", "income"]),
});

export type CategoryInput = z.input<typeof categoryInputSchema>;

export const paymentMethodInputSchema = z.object({
  name: z.string().trim().min(1, "Poné un nombre").max(40, "El nombre es muy largo"),
  // Las tarjetas de crédito se crean desde Tarjetas, con sus días de cierre y vencimiento.
  type: z.enum(["cash", "bank", "wallet"]),
});

export type PaymentMethodInput = z.input<typeof paymentMethodInputSchema>;

const day = z.number().int().min(1, "Día inválido").max(31, "Día inválido");
const dateString = z.string().refine(isISODate, "La fecha no es válida");
const cents = z.number().int().positive("El monto tiene que ser mayor a cero").max(MAX_CENTS);

export const cardInputSchema = z
  .object({
    name: z.string().trim().min(1, "Poné un nombre").max(40, "El nombre es muy largo"),
    holderType: z.enum(["own", "third_party"]),
    holderName: z.string().trim().max(40).nullable(),
    closingDay: day,
    dueDay: day,
    agreedPaymentDay: day.nullable(),
    limitCents: cents.nullable(),
    color: z.string().min(1).max(20),
  })
  .refine((value) => value.holderType === "own" || Boolean(value.holderName), {
    message: "Poné el nombre del titular",
    path: ["holderName"],
  });
export type CardInput = z.input<typeof cardInputSchema>;

export const ongoingInputSchema = z
  .object({
    description: z.string().trim().min(1, "Poné una descripción").max(140),
    categoryId: z.uuid("Elegí una categoría"),
    installmentCents: cents,
    nextNumber: z.number().int().min(1).max(60),
    totalCount: z.number().int().min(1).max(60),
  })
  .refine((value) => value.nextNumber <= value.totalCount, {
    message: "La próxima cuota no puede ser mayor al total de cuotas",
    path: ["nextNumber"],
  });
export type OngoingInput = z.input<typeof ongoingInputSchema>;

export const chargeInputSchema = z.object({
  kind: z.enum(["interest", "tax", "stamp", "fee", "other"]),
  description: z.string().trim().max(80).nullable(),
  amountCents: cents,
});
export type ChargeInput = z.input<typeof chargeInputSchema>;

export const paymentInputSchema = z.object({
  amountCents: cents,
  date: dateString,
  paymentMethodId: z.uuid("Elegí desde qué cuenta pagás"),
});
export type PaymentInput = z.input<typeof paymentInputSchema>;

export const statementDatesSchema = z.object({ closingDate: dateString, dueDate: dateString });
export type StatementDatesInput = z.input<typeof statementDatesSchema>;

export const billInputSchema = z.object({
  name: z.string().trim().min(1, "Poné un nombre").max(60),
  categoryId: z.uuid("Elegí una categoría"),
  estimatedCents: cents,
  dueDay: day,
  frequency: z.enum(["monthly", "bimonthly", "yearly"]),
  /** Primer mes en que vence (yyyy-MM). */
  anchorMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mes inválido"),
  paymentMethodId: z.uuid().nullable(),
  /** Datos del contrato, solo para el alquiler. */
  rent: z
    .object({
      startDate: dateString,
      durationMonths: z.number().int().min(1).max(120),
      adjustEveryMonths: z.number().int().min(1).max(60),
      indexName: z.string().trim().max(40).nullable(),
      nextAdjustmentDate: dateString.nullable(),
    })
    .nullable(),
});
export type BillInput = z.input<typeof billInputSchema>;

export const billPaymentSchema = z.object({
  amountCents: cents,
  date: dateString,
  paymentMethodId: z.uuid("Elegí con qué pagaste"),
});
export type BillPaymentInput = z.input<typeof billPaymentSchema>;

export const rentAdjustmentSchema = z.object({
  newCents: cents,
  effectiveDate: dateString,
});
export type RentAdjustmentInput = z.input<typeof rentAdjustmentSchema>;

export const debtInputSchema = z
  .object({
    kind: z.enum(["loan", "personal"]),
    counterparty: z.string().trim().min(1, "Poné a quién le debés").max(60),
    totalCents: cents.nullable(),
    /** Plan de cuotas: obligatorio en préstamos, opcional en deudas con personas. */
    plan: z
      .object({
        installmentCents: cents,
        installmentsCount: z.number().int().min(1).max(600),
        /** La próxima cuota a pagar ("cuota actual"). */
        nextNumber: z.number().int().min(1).max(600),
        dueDay: day,
      })
      .refine((plan) => plan.nextNumber <= plan.installmentsCount, {
        message: "La cuota actual no puede ser mayor al total de cuotas",
      })
      .nullable(),
    notes: z.string().trim().max(200).nullable(),
  })
  .refine((debt) => debt.kind !== "loan" || debt.plan !== null, {
    message: "Un préstamo necesita el plan de cuotas",
  })
  .refine((debt) => debt.kind !== "personal" || debt.totalCents !== null, {
    message: "Poné el monto de la deuda",
  });
export type DebtInput = z.input<typeof debtInputSchema>;

export const incomeSettingsSchema = z.object({
  salaryCents: cents,
  payDay: day,
  /** null = 50% del sueldo. */
  aguinaldoCents: cents.nullable(),
});
export type IncomeSettingsInput = z.input<typeof incomeSettingsSchema>;

export const incomeConfirmSchema = z.object({
  sourceId: z.uuid(),
  amountCents: cents,
  date: dateString,
  paymentMethodId: z.uuid().nullable(),
});
export type IncomeConfirmInput = z.input<typeof incomeConfirmSchema>;

export const budgetInputSchema = z.object({
  categoryId: z.uuid("Elegí una categoría"),
  monthlyCents: cents,
});
export type BudgetInput = z.input<typeof budgetInputSchema>;

export const goalInputSchema = z.object({
  name: z.string().trim().min(1, "Ponele un nombre a la meta").max(60, "El nombre es muy largo"),
  targetCents: cents,
  targetDate: dateString.nullable(),
  monthlyCents: z.number().int().min(0).max(MAX_CENTS),
});
export type GoalInputForm = z.input<typeof goalInputSchema>;

export const goalMovementSchema = z.object({
  kind: z.enum(["savings_deposit", "savings_withdrawal"]),
  amountCents: cents,
  date: dateString,
  paymentMethodId: z.uuid("Elegí una cuenta"),
});
export type GoalMovementInput = z.input<typeof goalMovementSchema>;

export function firstError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Datos inválidos";
}
