/*
 * Image type and size from the file's own bytes (plan §9): the name and the browser's Content-Type are never trusted.
 * PNG, JPEG, WebP and GIF only; SVG (can carry script) and anything else is refused.
 */
export type SniffedImage = { mimeType: "image/png" | "image/jpeg" | "image/webp" | "image/gif"; width: number; height: number };

export function sniffImage(bytes: Uint8Array): SniffedImage | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (start: number, length: number) => String.fromCharCode(...bytes.subarray(start, start + length));
  if (bytes.length >= 24 && bytes[0] === 0x89 && ascii(1, 3) === "PNG" && ascii(12, 4) === "IHDR") {
    return valid({ mimeType: "image/png", width: view.getUint32(16), height: view.getUint32(20) });
  }
  if (bytes.length >= 10 && (ascii(0, 6) === "GIF87a" || ascii(0, 6) === "GIF89a")) {
    return valid({ mimeType: "image/gif", width: view.getUint16(6, true), height: view.getUint16(8, true) });
  }
  if (bytes.length >= 30 && ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") {
    const chunk = ascii(12, 4);
    if (chunk === "VP8 ") return valid({ mimeType: "image/webp", width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff });
    if (chunk === "VP8L") {
      const bits = view.getUint32(21, true);
      return valid({ mimeType: "image/webp", width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 });
    }
    if (chunk === "VP8X") {
      const width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
      const height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
      return valid({ mimeType: "image/webp", width, height });
    }
    return null;
  }
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    // Walk the segments to the first start-of-frame marker, which holds the size.
    let offset = 2;
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) return null;
      const marker = bytes[offset + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        offset += 2;
        continue;
      }
      const length = view.getUint16(offset + 2);
      if ((marker >= 0xc0 && marker <= 0xcf) && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return valid({ mimeType: "image/jpeg", height: view.getUint16(offset + 5), width: view.getUint16(offset + 7) });
      }
      offset += 2 + length;
    }
    return null;
  }
  return null;
}

function valid(image: SniffedImage): SniffedImage | null {
  return image.width >= 1 && image.height >= 1 && image.width <= 20_000 && image.height <= 20_000 ? image : null;
}
