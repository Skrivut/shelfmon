// Finds a shelf price tag in a photo by its barcode, so the reader can zoom in on it.
// A barcode is the one part every printed tag shares: a wide strip of thin upright bars.

export const LOOK = 1600; // the longer side while looking; bars blur together in anything smaller
const CELL = 8;
const STRONG = 8; // the least side-to-side change, out of 255
const UPRIGHT = 2.5; // letters change both ways; bars change at least this many times more from side to side

/** Marks the small squares where the picture changes a lot from side to side but little up and down. */
function striped(gray, width, height) {
  const columns = Math.floor(width / CELL);
  const rows = Math.floor(height / CELL);
  const across = new Float32Array(columns * rows);
  const down = new Float32Array(columns * rows);
  for (let y = 1; y < rows * CELL - 1; y += 1) {
    for (let x = 1; x < columns * CELL - 1; x += 1) {
      const i = y * width + x;
      const cell = Math.floor(y / CELL) * columns + Math.floor(x / CELL);
      across[cell] += Math.abs(gray[i + 1] - gray[i - 1]);
      down[cell] += Math.abs(gray[i + width] - gray[i - width]);
    }
  }
  const on = across.map((_, i) => {
    // Count the squares beside it too, so a wide bar doesn't split a barcode in two.
    const x = i % columns;
    let a = 0;
    let d = 0;
    let count = 0;
    for (let step = Math.max(-2, -x); step <= Math.min(2, columns - 1 - x); step += 1) {
      a += across[i + step];
      d += down[i + step];
      count += CELL * CELL;
    }
    return a / count > STRONG && a > UPRIGHT * d ? 1 : 0;
  });
  return { on, columns, rows };
}

/** Groups of touching striped squares, as boxes. */
function groups({ on, columns, rows }) {
  const found = [];
  for (let start = 0; start < on.length; start += 1) {
    if (!on[start]) continue;
    const box = { left: columns, right: 0, top: rows, bottom: 0, size: 0 };
    const queue = [start];
    on[start] = 0;
    while (queue.length) {
      const i = queue.pop();
      const x = i % columns;
      const y = Math.floor(i / columns);
      box.left = Math.min(box.left, x);
      box.right = Math.max(box.right, x + 1);
      box.top = Math.min(box.top, y);
      box.bottom = Math.max(box.bottom, y + 1);
      box.size += 1;
      for (const [next, ok] of [[i - 1, x > 0], [i + 1, x < columns - 1], [i - columns, y > 0], [i + columns, y < rows - 1]]) {
        if (ok && on[next]) {
          on[next] = 0;
          queue.push(next);
        }
      }
    }
    found.push(box);
  }
  return found;
}

/** Boxes of the barcodes in a gray picture, as shares of its width and height. The likeliest comes first. */
export function findBarcodes(gray, width, height) {
  return groups(striped(gray, width, height))
    .map((box) => {
      const w = box.right - box.left;
      const h = box.bottom - box.top;
      const middle = ((box.left + box.right) / 2) * CELL / width;
      return { x: (box.left * CELL) / width, y: (box.top * CELL) / height, width: (w * CELL) / width, height: (h * CELL) / height, shape: w / h, full: box.size / (w * h), middle };
    })
    .filter((b) => b.width > 0.06 && b.shape > 1.8 && b.shape < 16 && b.full > 0.55)
    // Big and near the middle: that's the tag the shopper is pointing at, not its neighbour.
    .sort((a, b) => b.width * (1 - Math.abs(b.middle - 0.5)) - a.width * (1 - Math.abs(a.middle - 0.5)));
}

const WIDE = 1200; // how wide a zoomed-in tag is drawn

/** A blank white canvas. */
function blank(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.imageSmoothingQuality = "high";
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  return { canvas, context };
}

/** Brightness of every pixel, 0 to 255. */
export function grayPixels(context, width, height) {
  const { data } = context.getImageData(0, 0, width, height);
  const gray = new Float32Array(width * height);
  for (let i = 0; i < gray.length; i += 1) gray[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  return gray;
}

/** The name and price are printed just above the barcode. This draws that part, zoomed in. */
export function zoomIn(source, area, barcode) {
  const bars = barcode.width * area.width;
  const left = Math.max(0, barcode.x * area.width - 0.2 * bars);
  const right = Math.min(area.width, (barcode.x + barcode.width) * area.width + 0.1 * bars);
  const top = Math.max(0, barcode.y * area.height - 0.62 * bars);
  const bottom = barcode.y * area.height + 0.02 * bars;
  if (bottom - top < 0.25 * bars) return null; // the top of the tag is cut off
  const { canvas, context } = blank(WIDE, (WIDE * (bottom - top)) / (right - left));
  context.drawImage(source, area.x + left, area.y + top, right - left, bottom - top, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Each pixel divided by the average around it, so color, shadows and glare even out. Paper is about 1, ink much less. */
function evenOut(gray, width, height) {
  const sums = new Float64Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y += 1) {
    let row = 0;
    for (let x = 0; x < width; x += 1) {
      row += gray[y * width + x];
      sums[(y + 1) * (width + 1) + x + 1] = sums[y * (width + 1) + x + 1] + row;
    }
  }
  const reach = Math.round(width / 13);
  const even = new Float32Array(width * height);
  for (let y = 0; y < height; y += 1) {
    const y0 = Math.max(0, y - reach);
    const y1 = Math.min(height, y + reach + 1);
    for (let x = 0; x < width; x += 1) {
      const x0 = Math.max(0, x - reach);
      const x1 = Math.min(width, x + reach + 1);
      const sum = sums[y1 * (width + 1) + x1] - sums[y0 * (width + 1) + x1] - sums[y1 * (width + 1) + x0] + sums[y0 * (width + 1) + x0];
      even[y * width + x] = (gray[y * width + x] * (y1 - y0) * (x1 - x0)) / Math.max(1, sum);
    }
  }
  return even;
}
/** Boxes around each connected piece of ink. Label printers leave hairline gaps, so nearby ink counts as connected. */
function findPieces(ink, width, height) {
  const gap = 4;
  const seen = new Uint8Array(ink.length);
  const pieces = [];
  for (let start = 0; start < ink.length; start += 1) {
    if (!ink[start] || seen[start]) continue;
    const piece = { left: width, right: 0, top: height, bottom: 0 };
    const queue = [start];
    seen[start] = 1;
    while (queue.length) {
      const i = queue.pop();
      const x = i % width;
      const y = Math.floor(i / width);
      piece.left = Math.min(piece.left, x);
      piece.right = Math.max(piece.right, x + 1);
      piece.top = Math.min(piece.top, y);
      piece.bottom = Math.max(piece.bottom, y + 1);
      for (let dy = -gap; dy <= gap; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = x + dx;
          const ny = y + dy;
          const next = ny * width + nx;
          if (nx >= 0 && nx < width && ny >= 0 && ny < height && ink[next] && !seen[next]) {
            seen[next] = 1;
            queue.push(next);
          }
        }
      }
    }
    piece.width = piece.right - piece.left;
    piece.height = piece.bottom - piece.top;
    pieces.push(piece);
  }
  return pieces;
}

/** The big peso digits and the two small raised centavos beside them, or null. */
export function findPriceDigits(pieces, width) {
  const narrow = (p) => p.width < p.height * 0.9;
  const digits = pieces.filter((p) => p.width < p.height * 1.7 && p.width > p.height * 0.12).sort((a, b) => a.left - b.left);
  let best = null;
  for (const first of digits.filter((p) => narrow(p) && p.height > 0.07 * width && p.height < 0.25 * width)) {
    const pesos = [first];
    const centavos = [];
    for (const next of digits) {
      const last = centavos[centavos.length - 1] || pesos[pesos.length - 1];
      const space = next.left - last.right;
      if (next === first || next.left <= last.left || space < -0.15 * first.height || space > 0.35 * first.height) continue;
      const level = Math.abs(next.top - last.top) < 0.2 * first.height;
      const size = next.height / first.height;
      if (!level) continue;
      if (!centavos.length && size > 0.85 && size < 1.18 && narrow(next)) pesos.push(next);
      else if (size > 0.35 && size < 0.72) {
        if (narrow(next)) centavos.push(next);
        else if (!centavos.length) {
          // The two small digits touch, so split them down the middle.
          const half = Math.floor(next.width / 2);
          centavos.push({ ...next, right: next.left + half, width: half }, { ...next, left: next.left + half, width: next.width - half });
        }
      }
    }
    if (centavos.length === 2 && pesos.length <= 5 && (!best || pesos.length > best.pesos.length)) best = { pesos, centavos };
  }
  return best;
}

/** Two clean pictures from a zoomed-in tag: the price with normal centavos, and the product's name. */
export function splitTag(tag) {
  const { width, height } = tag;
  const even = evenOut(grayPixels(tag.getContext("2d"), width, height), width, height);
  // Glare fades the print and shadows thicken it, so try a few levels.
  let ink;
  let digits;
  for (const darkness of [0.8, 0.88, 0.7]) {
    ink = Uint8Array.from(even, (value) => (value < darkness ? 1 : 0));
    digits = findPriceDigits(findPieces(ink, width, height), width);
    if (digits) break;
  }
  if (!digits) return null;

  const tall = 64;
  const space = 14;
  const all = [...digits.pesos, ...digits.centavos];
  const sizes = all.map((p) => (p.width * tall) / p.height);
  const price = blank(sizes.reduce((a, b) => a + b, 0) + space * (all.length + 5), tall * 2);
  let x = space * 2;
  all.forEach((p, i) => {
    if (i === digits.pesos.length) {
      price.context.fillStyle = "#000";
      price.context.fillRect(x, tall * 1.5 - 11, 11, 11);
      x += 11 + space;
    }
    const digit = blank(p.width, p.height);
    const pixels = digit.context.createImageData(p.width, p.height);
    for (let dy = 0; dy < p.height; dy += 1) {
      for (let dx = 0; dx < p.width; dx += 1) {
        const at = (dy * p.width + dx) * 4;
        pixels.data.fill(ink[(p.top + dy) * width + p.left + dx] ? 0 : 255, at, at + 3);
        pixels.data[at + 3] = 255;
      }
    }
    digit.context.putImageData(pixels, 0, 0);
    price.context.drawImage(digit.canvas, x, tall / 2, sizes[i], tall);
    x += sizes[i] + space;
  });

  // The name is above the price, and any QR code is to the right of it.
  const last = digits.centavos[1];
  const clean = blank(width, height);
  const pixels = clean.context.createImageData(width, height);
  even.forEach((value, i) => {
    pixels.data.fill(Math.max(0, Math.min(255, (value - 0.3) * 364)), i * 4, i * 4 + 3);
    pixels.data[i * 4 + 3] = 255;
  });
  clean.context.putImageData(pixels, 0, 0);
  const right = Math.min(width, last.right + 0.4 * digits.pesos[0].height);
  const bottom = Math.max(...digits.pesos.map((p) => p.top));
  // Photos are rarely straight, so the name is drawn at a few angles and the clearest one is used.
  const names = [0, -3, -6, 3].map((degrees) => {
    const name = blank(right, bottom + 40);
    name.context.translate(right / 2, bottom / 2 + 20);
    name.context.rotate((degrees * Math.PI) / 180);
    name.context.drawImage(clean.canvas, 0, 0, right, bottom, -right / 2, -bottom / 2, right, bottom);
    return name.canvas;
  });
  return { price: price.canvas, names };
}