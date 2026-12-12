// Copies the Tesseract text reader into public/ocr, so scanning uses our own files and no outside server.
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const target = join(root, "public", "ocr");
mkdirSync(target, { recursive: true });

const files = [
  "tesseract.js/dist/worker.min.js",
  // Tesseract picks the fastest version the phone supports.
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "tesseract.js-core/tesseract-core-simd-lstm.wasm.js",
  "tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js",
  "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
];
for (const file of files) copyFileSync(join(root, "node_modules", file), join(target, file.split("/").pop()));
