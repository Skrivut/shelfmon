// Reads price tags with Tesseract, an open-source text reader that runs inside the browser.
// The photo never leaves the device; only the text it finds is sent to the backend.

import { findBarcodes, grayPixels, LOOK, splitTag, zoomIn } from "./tag";

let starting = null;

/** Starts the reader once. Call it early, because the first visit downloads about 5 MB. */
export function startReader() {
  if (!starting) {
    const files = `${window.location.origin}/ocr`;
    starting = import("tesseract.js")
      .then(async ({ createWorker, PSM }) => {
        const worker = await createWorker("eng", 1, { workerPath: `${files}/worker.min.js`, corePath: files, langPath: files });
        // Tags have text scattered around, not paragraphs.
        await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
        return worker;
      })
      .catch((error) => {
        starting = null; // let the next try start over
        throw error;
      });
  }
  return starting;
}

/** Gray, at most 1000px wide, with full contrast. This read noisy test photos that failed untouched. */
export function prepare(source, { x, y, width, height }) {
  const scale = Math.min(1, 1000 / width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.imageSmoothingQuality = "high";
  context.drawImage(source, x, y, width, height, 0, 0, canvas.width, canvas.height);

  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = image;
  const counts = new Array(256).fill(0);
  for (let i = 0; i < data.length; i += 4) {
    const gray = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    data[i] = gray;
    counts[gray] += 1;
  }
  // Ignore the darkest and brightest 1%, such as glare.
  const edge = (data.length / 4) * 0.01;
  const limit = (levels) => {
    let seen = 0;
    return levels.find((level) => (seen += counts[level]) > edge);
  };
  const levels = [...counts.keys()];
  const dark = limit(levels);
  const range = Math.max(1, limit(levels.reverse()) - dark);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = data[i + 1] = data[i + 2] = ((data[i] - dark) / range) * 255;
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

async function readLines(worker, canvas) {
  const { data } = await worker.recognize(canvas, {}, { blocks: true, text: false });
  return (data.blocks || [])
    .flatMap((block) => block.paragraphs.flatMap((paragraph) => paragraph.lines))
    .slice(0, 100)
    .map((line) => ({
      text: line.text.trim().slice(0, 300),
      words: line.words.slice(0, 60).map((word) => ({ text: word.text.slice(0, 100), height: word.bbox.y1 - word.bbox.y0 })),
    }));
}

/** Some stores cut a long name at 25 letters, even inside a word: "Peanut Butt" / "er 80g". */
export function joinName(text) {
  return text
    .split("\n")
    .map((line) => line.replace(/[^\w\s.,'&%()/-]/g, "").replace(/^[^a-z\d]+|[^a-z\d.)%]+$/gi, "")) // marks read from the tag's edges
    .filter((line) => /[a-z]{2}|\d\s?(g|kg|ml|l)\b/i.test(line))
    .reduce((name, line, i, lines) => {
      const before = i ? lines[i - 1] : "";
      const cut = before.length >= 23 && ((/[a-z]$/.test(before) && /^[a-z]/.test(line)) || (/\d$/.test(before) && /^\d/.test(line)));
      return name + (cut || !name ? "" : " ") + line;
    }, "");
}

/** Reads the name and price of the tag the photo is pointing at, or null if there's no tag with a barcode. */
async function readTag(worker, source, area) {
  const scale = Math.min(1, LOOK / Math.max(area.width, area.height));
  const width = Math.round(area.width * scale);
  const height = Math.round(area.height * scale);
  const small = document.createElement("canvas");
  small.width = width;
  small.height = height;
  const context = small.getContext("2d", { willReadFrequently: true });
  context.drawImage(source, area.x, area.y, area.width, area.height, 0, 0, width, height);

  for (const barcode of findBarcodes(grayPixels(context, width, height), width, height).slice(0, 4)) {
    const tag = zoomIn(source, area, barcode);
    const parts = tag && splitTag(tag);
    if (!parts) continue;
    await worker.setParameters({ tessedit_pageseg_mode: "7", tessedit_char_whitelist: "0123456789." });
    const price = (await worker.recognize(parts.price)).data.text.trim();
    await worker.setParameters({ tessedit_pageseg_mode: "6", tessedit_char_whitelist: "" });
    if (!/^\d{1,5}\.\d{2}$/.test(price)) continue;

    let best = { score: 0, text: "" };
    for (const picture of parts.names) {
      const { data } = await worker.recognize(picture);
      // A readable pack size is a good sign the rest was read well too.
      const score = data.confidence + (/\d\s?(g|kg|ml|l)\b/i.test(data.text) ? 15 : 0);
      if (score > best.score && /[a-z]{3}/i.test(data.text)) best = { score, text: data.text };
      if (best.score >= 95) break;
    }
    const line = (text, size) => ({ text, words: text.split(/\s+/).slice(0, 60).map((word) => ({ text: word.slice(0, 100), height: size })) });
    const name = joinName(best.text).slice(0, 300);
    return { name, lines: [...(name ? [line(name, 1)] : []), line(price, 2)] };
  }
  return null;
}

/** Finds the text in a photo. The price tag is read up close; without one, the whole photo is read and `name` is empty. */
export async function readPhoto(source, area, picture) {
  const worker = await startReader();
  try {
    const tag = await readTag(worker, source, area);
    if (tag) return tag;
  } finally {
    await worker.setParameters({ tessedit_pageseg_mode: "11", tessedit_char_whitelist: "" });
  }
  return { name: "", lines: await readLines(worker, picture) };
}
/** Opens a chosen photo the right way up. */
export async function openPhoto(file) {
  const image = new Image();
  const url = URL.createObjectURL(file);
  try {
    // Not image.decode(): it can wait forever while the browser isn't drawing the page.
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = url;
    });
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}
