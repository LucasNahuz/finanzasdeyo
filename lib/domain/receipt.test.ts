import { describe, expect, it } from "vitest";
import { parseReceipt } from "./receipt";

// Textos tal como salen de leer comprobantes reales (con el ruido del reconocimiento de texto).
const MERCADO_PAGO = `LT
mercado
pago
Comprobante de transferencia
6/diciembre/2026 a las 18:55.
$ 100
Motivo: Varios
Origen y destino
EG Juan Carlos Perez
Mercado Pago
CVU: 0000003100000000000001
CUIT/CUIL: 20-11111111-1
EG Maria Laura Gomez
Mercado Pago
CVU: 0000003100000000000002
CUIT/CUIL: 27-22222222-2
N.* de operación de Mercado Pago
193762473436
Mago, tu asistente
Hacé pagos y
Transferí $ 3.00
para Alejandra`;

const MACRO = `ha
Macro

Comprobante de transferencia
Datos de transferencia
Para

Maria Laura Gomez
Cuenta

Mercado Libre Srl - $ ...5527
CUIL/CUIT

27222222222

cvu
0000003100000000000002
Desde

PEREZ JUAN CARLOS

Cuenta

Banco Macro - Banco Macro - CA ARS 9106
Monto

$ 1.250.300,50

Concepto

Varios

Fecha y hora

06/12/2026 - 18:55 h`;

const PERSONAL_PAY = `               Transferencia enviada a

         Maria Laura Gomez

                      $ 15.000
                  06/12/26     18:56:32

Medio de pago
Dinero Personal Pay

Envía
JUAN CARLOS PEREZ

Banco/Billetera de origen
Personal Pay

Destinatario
MARIA LAURA GOMEZ

Banco/Billetera de destino
MERCADO PAGO`;

describe("leer comprobantes", () => {
  const today = "2026-12-06";

  it("Mercado Pago: toma el monto de arriba (no el de la publicidad) y el destinatario", () => {
    expect(parseReceipt(MERCADO_PAGO, today)).toEqual({
      amountCents: 10000,
      date: "2026-12-06",
      counterpart: "Maria Laura Gomez",
      source: "Mercado Pago",
    });
  });

  it("Banco Macro: usa el rótulo Monto e ignora la cuenta enmascarada", () => {
    expect(parseReceipt(MACRO, today)).toEqual({
      amountCents: 125030050,
      date: "2026-12-06",
      counterpart: "Maria Laura Gomez",
      source: "Banco Macro",
    });
  });

  it("Personal Pay: fecha con año de dos dígitos y origen aunque el destino sea Mercado Pago", () => {
    expect(parseReceipt(PERSONAL_PAY, today)).toEqual({
      amountCents: 1500000,
      date: "2026-12-06",
      counterpart: "Maria Laura Gomez",
      source: "Personal Pay",
    });
  });

  it("no inventa datos cuando no los encuentra", () => {
    expect(parseReceipt("Hola, te paso el alias", today)).toEqual({
      amountCents: null,
      date: null,
      counterpart: null,
      source: null,
    });
    // Fechas imposibles o futuras se descartan.
    expect(parseReceipt("$ 500 31/02/2026", today).date).toBeNull();
    expect(parseReceipt("$ 500 07/12/2026", today).date).toBeNull();
    expect(parseReceipt("Total $ 0", today).amountCents).toBeNull();
  });

  it("lee montos con y sin centavos", () => {
    expect(parseReceipt("$100", today).amountCents).toBe(10000);
    expect(parseReceipt("$ 2.500,5", today).amountCents).toBe(250050);
    expect(parseReceipt("$ 12345,67", today).amountCents).toBe(1234567);
  });

  it("Mercado Pago leído en dos pasadas, con el ícono mal leído de distintas formas", () => {
    const first = MERCADO_PAGO.replace("EG Maria Laura Gomez", "E) maria laura gomez x9").replace("CVU: 0000003100000000000002", "CVvuU: 0000003100000000000002").replace("$ 100\n", "");
    const second = MERCADO_PAGO.replace("EG Juan", "G Juan").replace("EG Maria", "< Maria").replace("CVU: 0000003100000000000002", "CVvuU: 0000003100000000000002");
    const lines = [...first.split("\n"), ...second.split("\n")].map((text) => ({
      text,
      size: text === "$ 100" ? 77 : 17,
    }));
    expect(parseReceipt(lines, today)).toMatchObject({ amountCents: 10000, counterpart: "Maria Laura Gomez" });
  });

  it("entre varios montos gana el de letra más grande, aunque aparezca después", () => {
    const lines = [
      { text: "Transferí $ 3.00", size: 14 },
      { text: "6/diciembre/2026 a las 18:55.", size: 20 },
      { text: "$ 100", size: 48 },
      { text: "Transferí $ 9.999", size: 14 },
    ];
    expect(parseReceipt(lines, today)).toMatchObject({ amountCents: 10000, date: "2026-12-06" });
    // Con el rótulo "Monto", el tamaño no importa.
    expect(parseReceipt([{ text: "$ 50", size: 99 }, { text: "Monto", size: 10 }, { text: "$ 70", size: 10 }], today).amountCents).toBe(7000);
  });
});
