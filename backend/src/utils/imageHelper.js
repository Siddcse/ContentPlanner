/**
 * Validate image buffer magic bytes for JPEG, PNG, or WebP.
 * Returns the detected MIME type or null if unsupported/corrupt.
 */
const detectImageMime = (buffer) => {
  if (!Buffer.isBuffer(buffer)) return null;
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return 'image/png';
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
};

/**
 * Normalize stored binary image fields (Node Buffer, Uint8Array, or MongoDB BSON Binary
 * returned by Mongoose `.lean()`) into a raw Node Buffer for Express `res.send()`.
 */
const toImageBuffer = (raw) => {
  if (!raw) return null;
  if (Buffer.isBuffer(raw)) return raw;
  if (raw instanceof Uint8Array) {
    return Buffer.from(raw.buffer, raw.byteOffset, raw.byteLength);
  }
  if (typeof raw === 'object' && raw.buffer instanceof Uint8Array) {
    const len = typeof raw.length === 'function' ? raw.length() : raw.buffer.byteLength;
    return Buffer.from(raw.buffer.buffer, raw.buffer.byteOffset, len);
  }
  if (typeof raw === 'string') {
    return Buffer.from(raw, 'base64');
  }
  return null;
};

module.exports = {
  detectImageMime,
  toImageBuffer,
};
