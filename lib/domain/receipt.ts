import { isISODate, type ISODate } from "./dates";

/** Lo que se pudo leer de un comprobante de transferencia. Cada dato puede faltar. */
export type Receipt = {
  amountCents: number | null;
  date: ISODate | null;
  /** A quién se le transfirió. */
  counterpart: string | null;
  /** App o banco que emitió el comprobante. */
  source: "Mercado Pago" | "Personal Pay" | "Banco Macro" | null;
};

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

// "$ 1.234.567,50", "$100", "$ 3.00" (toma el 3). Tiene que haber un dígito pegado al signo:
// así "$ ...5527" (una cuenta enmascarada) no cuenta como monto.
const AMOUNT = /\$\s{0,2}(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?(?!\d)/;

function toCents(match: RegExpMatchArray): number | null {
  const whole = Number(match[1]!.replace(/\./g, ""));
  const cents = match[2] ? Number(match[2].padEnd(2, "0")) : 0;
  const total = whole * 100 + cents;
  return Number.isSafeInteger(total) && total > 0 ? total : null;
}

/** Un renglón leído del comprobante, con el alto de su letra si se conoce (en cualquier unidad). */
export type ReceiptLine = { text: string; size?: number };

function findAmount(lines: ReceiptLine[]): number | null {
  // Si el comprobante rotula el monto ("Monto" y abajo "$ 100"), ese manda.
  for (let i = 0; i < lines.length; i++) {
    if (!/^(monto|importe)\b/i.test(lines[i]!.text)) continue;
    for (const line of [lines[i]!, lines[i + 1]]) {
      const match = line?.text.match(AMOUNT);
      if (match) return toCents(match);
    }
  }
  // Si no, el escrito en letra más grande (así no gana el de una publicidad al pie)
  // y, a igual tamaño o sin tamaños, el primero que aparece.
  let best: { cents: number; size: number } | null = null;
  for (const line of lines) {
    const match = line.text.match(AMOUNT);
    const cents = match ? toCents(match) : null;
    if (cents !== null && (!best || (line.size ?? 0) > best.size * 1.15)) {
      best = { cents, size: line.size ?? 0 };
    }
  }
  return best?.cents ?? null;
}

function iso(year: number, month: number, day: number): ISODate | null {
  const value = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  if (!isISODate(value)) return null;
  // isISODate valida el formato; esto descarta días que no existen (31/02).
  const check = new Date(Date.UTC(year, month - 1, day));
  return check.getUTCMonth() === month - 1 && check.getUTCDate() === day ? value : null;
}

function findDate(text: string, today: ISODate): ISODate | null {
  const candidates: (ISODate | null)[] = [];
  for (const m of text.matchAll(/\b(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})\b/g)) {
    const year = m[3]!.length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    candidates.push(iso(year, Number(m[2]), Number(m[1])));
  }
  for (const m of text.matchAll(/\b(\d{1,2})\s*(?:\/|de)\s*([a-záéíóú]+)\s*(?:\/|de)\s*(\d{4})\b/gi)) {
    const month = MONTHS.indexOf(m[2]!.toLowerCase().replace("setiembre", "septiembre"));
    if (month >= 0) candidates.push(iso(Number(m[3]), month + 1, Number(m[1])));
  }
  // Un comprobante no puede ser de una fecha futura: si se leyó mal, mejor no proponer nada.
  return candidates.find((date): date is ISODate => date !== null && date <= today) ?? null;
}

function findSource(lines: string[], text: string): Receipt["source"] {
  if (/(origen|medio de pago)\s+(dinero\s+)?personal pay/i.test(text)) return "Personal Pay";
  const head = lines.slice(0, 4).join(" ");
  if (/\bmacro\b/i.test(head)) return "Banco Macro";
  if (/mercado\s*pago/i.test(head) || /operaci[oó]n de mercado pago/i.test(text)) return "Mercado Pago";
  if (/personal pay/i.test(head)) return "Personal Pay";
  return null;
}

/** Saca restos de íconos mal leídos ("EG Constanza…") y ordena mayúsculas. */
function cleanName(raw: string): string | null {
  let name = raw.replace(/\s+/g, " ").trim();
  // El ícono de al lado del nombre suele leerse como una "palabra" corta: "EG", "G", "E)", "<".
  // Se descarta si tiene símbolos o es todo mayúsculas y lo que sigue parece un nombre.
  for (let i = 0; i < 2; i++) {
    const noise = name.match(/^(\S{1,3}) (?=[A-ZÁÉÍÓÚÑ][a-záéíóúñ])/);
    if (!noise || /^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+$/.test(noise[1]!)) break;
    name = name.slice(noise[0].length);
  }
  name = name.replace(/^[^A-Za-zÁÉÍÓÚÑáéíóúñ]+/, "");
  if (!/^[A-Za-zÁÉÍÓÚÑáéíóúñ.' -]{3,60}$/.test(name)) return null;
  return name
    .toLowerCase()
    .replace(/(^|[\s'-])([a-záéíóúñ])/g, (_, sep: string, letter: string) => sep + letter.toUpperCase());
}

function findCounterpart(lines: string[]): string | null {
  const after = (label: RegExp) => {
    const index = lines.findIndex((line) => label.test(line));
    return index >= 0 && lines[index + 1] ? cleanName(lines[index + 1]!) : null;
  };
  const labeled = after(/^(destinatario|para)$/i) ?? after(/^transferencia enviada a$/i);
  if (labeled) return labeled;
  // Mercado Pago: "Origen y destino", y cada persona es un nombre seguido de su entidad y su CVU/CBU.
  const names: string[] = [];
  for (let i = 0; i + 2 < lines.length; i++) {
    // Se reconoce por los 22 dígitos del CVU/CBU: el rótulo a veces se lee mal ("CVvuU:").
    if (/(^|\D)\d{22}(\D|$)/.test(lines[i + 2]!)) {
      const name = cleanName(lines[i]!);
      // Sin repetidos: el comprobante se lee en dos pasadas y cada nombre puede aparecer dos veces.
      if (name && !names.includes(name)) names.push(name);
    }
  }
  // El primero es quien envía (vos) y el segundo quien recibe.
  return names.length >= 2 ? names[1]! : null;
}

/** Interpreta los renglones de un comprobante (leídos de un PDF o de una imagen). */
export function parseReceipt(input: string | ReceiptLine[], today: ISODate): Receipt {
  const raw: ReceiptLine[] =
    typeof input === "string" ? input.split(/\r?\n/).map((text) => ({ text })) : input;
  const sized = raw
    .map((line) => ({ ...line, text: line.text.replace(/\s+/g, " ").trim() }))
    .filter((line) => line.text);
  const lines = sized.map((line) => line.text);
  const flat = lines.join(" ");
  return {
    amountCents: findAmount(sized),
    date: findDate(flat, today),
    counterpart: findCounterpart(lines),
    source: findSource(lines, flat),
  };
}
