import { parseReceipt, type Receipt, type ReceiptLine } from "@/lib/domain/receipt";
import type { ISODate } from "@/lib/domain/dates";

/**
 * Lee un comprobante (imagen o PDF) en el propio dispositivo: el archivo no se sube a ningún lado.
 * Las librerías pesadas se cargan recién acá, no con el resto de la app.
 */
export async function readReceiptFile(file: Blob, today: ISODate): Promise<Receipt> {
  const lines = file.type === "application/pdf" ? await readPdf(file) : await readImage(file);
  return parseReceipt(lines, today);
}

const OCR_ASSETS = "/ocr";
/** Ancho de trabajo: las capturas de celu son más grandes de lo que hace falta para leerlas. */
const MAX_WIDTH = 1400;

async function toCanvas(source: ImageBitmap, width: number): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = Math.round((source.height / source.width) * width);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No se pudo preparar la imagen");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

async function readImage(file: Blob): Promise<ReceiptLine[]> {
  const bitmap = await createImageBitmap(file);
  try {
    return await ocr(await toCanvas(bitmap, Math.min(bitmap.width, MAX_WIDTH)));
  } finally {
    bitmap.close();
  }
}

/**
 * Reconoce el texto en dos pasadas sobre la misma imagen. La primera lee la página en orden
 * (sirve para "Para", "Monto" y lo que viene abajo de cada rótulo). La segunda busca texto
 * suelto: rescata los números muy grandes, como el monto de Mercado Pago, que la primera a
 * veces saltea. Sus renglones van al final para no desordenar los de la primera.
 */
async function ocr(canvas: HTMLCanvasElement): Promise<ReceiptLine[]> {
  const { createWorker, PSM } = await import("tesseract.js");
  const worker = await createWorker("spa", 1, {
    workerPath: `${OCR_ASSETS}/worker.min.js`,
    corePath: OCR_ASSETS,
    langPath: OCR_ASSETS,
    gzip: true,
    workerBlobURL: false,
  });
  try {
    const lines: ReceiptLine[] = [];
    for (const mode of [PSM.AUTO, PSM.SPARSE_TEXT]) {
      await worker.setParameters({ tessedit_pageseg_mode: mode });
      const { data } = await worker.recognize(canvas, {}, { blocks: true });
      for (const block of data.blocks ?? []) {
        for (const paragraph of block.paragraphs) {
          for (const line of paragraph.lines) {
            lines.push({ text: line.text, size: line.bbox.y1 - line.bbox.y0 });
          }
        }
      }
    }
    return lines;
  } finally {
    await worker.terminate();
  }
}

async function readPdf(file: Blob): Promise<ReceiptLine[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = `${OCR_ASSETS}/pdf.worker.min.mjs`;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const pdf = await task.promise;
  try {
    const page = await pdf.getPage(1);
    const content = await page.getTextContent();
    // Junta los fragmentos por renglón (misma altura en la página), de arriba hacia abajo.
    const rows = new Map<number, { x: number; text: string; size: number }[]>();
    for (const item of content.items) {
      if (!("str" in item) || !item.str.trim()) continue;
      const y = Math.round(item.transform[5] as number);
      const row = rows.get(y) ?? [];
      row.push({ x: item.transform[4] as number, text: item.str, size: item.height });
      rows.set(y, row);
    }
    const lines = [...rows.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([, row]) => ({
        text: row.sort((a, b) => a.x - b.x).map((part) => part.text).join(" "),
        size: Math.max(...row.map((part) => part.size)),
      }));
    if (lines.length > 0) return lines;

    // PDF sin texto (una imagen pegada): se dibuja la página y se lee como imagen.
    const viewport = page.getViewport({ scale: MAX_WIDTH / page.getViewport({ scale: 1 }).width });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await page.render({ canvas, viewport }).promise;
    return await readImage(await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("No se pudo leer el PDF"))), "image/png"),
    ));
  } finally {
    await task.destroy();
  }
}
