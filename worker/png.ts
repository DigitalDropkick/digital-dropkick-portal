import { HTTPException } from "hono/http-exception";
const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
const reject = (message: string): never => {
  throw new HTTPException(400, { message });
};
const crcTable = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc = (bytes: Uint8Array) => {
  let c = 0xffffffff;
  for (const b of bytes) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function join(parts: Uint8Array[]) {
  const all = new Uint8Array(parts.reduce((n, x) => n + x.length, 0));
  let i = 0;
  for (const p of parts) {
    all.set(p, i);
    i += p.length;
  }
  return all;
}
function chunk(type: string, bytes: Uint8Array) {
  const output = new Uint8Array(bytes.length + 12);
  const view = new DataView(output.buffer);
  view.setUint32(0, bytes.length);
  output.set(new TextEncoder().encode(type), 4);
  output.set(bytes, 8);
  view.setUint32(output.length - 4, crc(output.subarray(4, output.length - 4)));
  return output;
}
async function bounded(stream: ReadableStream<Uint8Array>, limit: number) {
  const parts: Uint8Array[] = [];
  const reader = stream.getReader();
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      reject("This image is too large. Please choose a smaller image.");
    }
    parts.push(value);
  }
  return join(parts);
}
export async function sanitizePng(request: Request) {
  if (!request.body || request.headers.get("Content-Type") !== "image/png")
    reject("Choose an image using the portal image picker.");
  const bytes = await bounded(request.body!, 5 * 1024 * 1024);
  if (!signature.every((n, i) => bytes[i] === n))
    reject("This is not a valid PNG image.");
  const view = new DataView(bytes.buffer);
  let offset = 8;
  let ihdr: Uint8Array | undefined;
  let ended = false;
  const compressed: Uint8Array[] = [];
  let sawData = false;
  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset);
    if (length > 5 * 1024 * 1024 || offset + 12 + length > bytes.length)
      reject("The image is incomplete.");
    const type = new TextDecoder().decode(
      bytes.subarray(offset + 4, offset + 8),
    );
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    if (
      view.getUint32(offset + 8 + length) !==
      crc(bytes.subarray(offset + 4, offset + 8 + length))
    )
      reject("The image failed its integrity check.");
    if (type === "IHDR") {
      if (ihdr || offset !== 8 || length !== 13)
        reject("Invalid image header.");
      ihdr = data.slice();
    } else if (type === "IDAT") {
      if (!ihdr || ended) reject("Invalid image layout.");
      sawData = true;
      compressed.push(data);
    } else if (type === "IEND") {
      if (length !== 0 || !sawData) reject("Invalid image ending.");
      ended = true;
      offset += 12;
      break;
    } else if (type === "acTL" || type === "fcTL" || type === "fdAT")
      reject("Animated images are not accepted.");
    else if (type[0] === type[0].toUpperCase())
      reject("Choose a standard RGB image using the portal picker.");
    offset += 12 + length;
  }
  if (!ihdr || !ended || offset !== bytes.length)
    reject("The image is incomplete.");
  const header = new DataView(ihdr!.buffer);
  const width = header.getUint32(0),
    height = header.getUint32(4);
  const color = ihdr![9];
  if (
    !width ||
    !height ||
    width > 2048 ||
    height > 2048 ||
    width * height > 4000000 ||
    ihdr![8] !== 8 ||
    ![2, 6].includes(color) ||
    ihdr![10] !== 0 ||
    ihdr![11] !== 0 ||
    ihdr![12] !== 0
  )
    reject(
      "Choose a smaller, non-interlaced RGB image using the portal picker.",
    );
  const stride = width * (color === 6 ? 4 : 3) + 1;
  const expected = stride * height;
  let raw: Uint8Array;
  try {
    raw = await bounded(
      new Blob([join(compressed)])
        .stream()
        .pipeThrough(new DecompressionStream("deflate")),
      expected,
    );
  } catch {
    reject("The image could not be decoded.");
  }
  if (raw!.length !== expected) reject("Invalid image dimensions.");
  for (let y = 0; y < height; y++)
    if (raw![y * stride] > 4) reject("Invalid image filter.");
  const encoded = await bounded(
    new Blob([raw!]).stream().pipeThrough(new CompressionStream("deflate")),
    20 * 1024 * 1024,
  );
  return join([
    signature,
    chunk("IHDR", ihdr!),
    chunk("IDAT", encoded),
    chunk("IEND", new Uint8Array()),
  ]);
}
