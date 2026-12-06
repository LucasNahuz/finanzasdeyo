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

export function firstError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Datos inválidos";
}
