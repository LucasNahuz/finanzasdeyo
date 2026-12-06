// Tipos de la app (camelCase), separados de las filas de la base.

export type CategoryKind = "expense" | "income";

export type Category = {
  id: string;
  name: string;
  icon: string;
  color: string;
  kind: CategoryKind;
  archived: boolean;
};

export type PaymentMethodType = "cash" | "bank" | "wallet" | "credit_card";

export type PaymentMethod = {
  id: string;
  name: string;
  type: PaymentMethodType;
  archived: boolean;
};

export type MovementKind =
  | "expense"
  | "income"
  | "card_payment"
  | "debt_payment"
  | "savings_deposit"
  | "savings_withdrawal";

export type Movement = {
  id: string;
  kind: MovementKind;
  amountCents: number;
  date: string;
  description: string | null;
  categoryId: string | null;
  paymentMethodId: string | null;
};

export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

export const PAYMENT_METHOD_TYPE_LABELS: Record<PaymentMethodType, string> = {
  cash: "Efectivo",
  bank: "Cuenta bancaria / débito",
  wallet: "Billetera virtual",
  credit_card: "Tarjeta de crédito",
};
