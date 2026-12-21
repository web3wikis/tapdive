// Image sizes: read them from file headers, and fit them to a model's vision limits.

/**
 * Largest aspect-preserving size that fits a model's vision limits.
 * Port of Anthropic's published resize rule (28 px patches, edge and token caps).
 * Sending at this size means Claude does not resize again, so its pixel
 * coordinates match our image 1:1.
 */
export function fitSize(width, height, { maxEdge = 1568, maxTokens = 4784, patch = 28 } = {}) {
  const fits = (w, h) =>
    Math.ceil(w / patch) * patch <= maxEdge &&
    Math.ceil(h / patch) * patch <= maxEdge &&
    Math.ceil(w / patch) * Math.ceil(h / patch) <= maxTokens;
  if (fits(width, height)) return { width, height };
  if (height > width) {
    const r = fitSize(height, width, { maxEdge, maxTokens, patch });
    return { width: r.height, height: r.width };
  }
  const aspect = width / height;
  let lo = 1, hi = width;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (fits(mid, Math.max(roundHalfEven(mid / aspect), 1))) lo = mid;
    else hi = mid;
  }
  return { width: lo, height: Math.max(roundHalfEven(lo / aspect), 1) };
}

function roundHalfEven(x) {
  const f = Math.floor(x), d = x - f;
  if (d > 0.5) return f + 1;
  if (d < 0.5) return f;
  return f % 2 === 0 ? f : f + 1;
}

/** Width and height from a PNG, JPEG or WebP header, without decoding the image. */
export function imageSize(buf) {
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), mediaType: 'image/png' };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0xff) { i += marker === 0xff ? 1 : 2; continue; }
      const len = buf.readUInt16BE(i + 2);
      // Start of frame markers carry the size (not DHT c4, JPG c8, DAC cc).
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7), mediaType: 'image/jpeg' };
      }
      i += 2 + len;
    }
  }
  if (buf.length > 30 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const kind = buf.toString('ascii', 12, 16);
    if (kind === 'VP8X') return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3), mediaType: 'image/webp' };
    if (kind === 'VP8L') {
      const b = buf.readUInt32LE(21);
      return { width: 1 + (b & 0x3fff), height: 1 + ((b >> 14) & 0x3fff), mediaType: 'image/webp' };
    }
    if (kind === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff, mediaType: 'image/webp' };
  }
  throw new Error('Unsupported image. Use a JPEG, PNG or WebP photo.');
}
