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

export function firstError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Datos inválidos";
}
