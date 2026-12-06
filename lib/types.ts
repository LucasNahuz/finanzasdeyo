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
  /** Compras con tarjeta: total de cuotas del plan. */
  installmentsCount: number | null;
  /** Mayor a 1 en "cuotas en curso" cargadas a mitad de camino. */
  firstInstallmentNumber: number | null;
  /** Pagos de resumen: a qué resumen corresponde. */
  statementId: string | null;
};

export type CardInfo = {
  id: string;
  paymentMethodId: string;
  name: string;
  holderType: "own" | "third_party";
  holderName: string | null;
  closingDay: number;
  dueDay: number;
  agreedPaymentDay: number | null;
  limitCents: number | null;
  color: string;
  archived: boolean;
  /** Resúmenes ya creados (pueden tener fechas editadas a mano). */
  statements: Array<{ id: string; period: string; closingDate: string; dueDate: string; datesEdited: boolean }>;
};

export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

export const PAYMENT_METHOD_TYPE_LABELS: Record<PaymentMethodType, string> = {
  cash: "Efectivo",
  bank: "Cuenta bancaria / débito",
  wallet: "Billetera virtual",
  credit_card: "Tarjeta de crédito",
};
