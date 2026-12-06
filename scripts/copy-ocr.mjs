// Copia a public/ocr los archivos que el lector de comprobantes carga en el navegador
// (reconocimiento de texto y lector de PDF). Se sirven desde la propia app, sin CDNs:
// el comprobante nunca sale del dispositivo. Corre antes de `dev` y de `build`.
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "public", "ocr");
mkdirSync(out, { recursive: true });

const files = [
  "tesseract.js/dist/worker.min.js",
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "tesseract.js-core/tesseract-core-simd-lstm.wasm.js",
  "tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js",
  "@tesseract.js-data/spa/4.0.0_best_int/spa.traineddata.gz",
  "pdfjs-dist/build/pdf.worker.min.mjs",
];
for (const file of files) {
  copyFileSync(join(root, "node_modules", file), join(out, file.split("/").pop()));
}
console.log(`public/ocr: ${files.length} archivos copiados`);
