// Reads price tags with Tesseract, an open-source text reader that runs inside the browser.
// The photo never leaves the device; only the text it finds is sent to the backend.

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

export async function readLines(canvas) {
  const worker = await startReader();
  const { data } = await worker.recognize(canvas, {}, { blocks: true, text: false });
  return (data.blocks || [])
    .flatMap((block) => block.paragraphs.flatMap((paragraph) => paragraph.lines))
    .slice(0, 100)
    .map((line) => ({
      text: line.text.trim().slice(0, 300),
      words: line.words.slice(0, 60).map((word) => ({ text: word.text.slice(0, 100), height: word.bbox.y1 - word.bbox.y0 })),
    }));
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
