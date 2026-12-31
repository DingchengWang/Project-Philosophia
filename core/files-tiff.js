(() => {
  'use strict';

  // Preview only the first directory of a classic, uncompressed TIFF.
  const maxSide = 8192;
  const tags = new Set([256, 257, 258, 259, 262, 266, 273, 274, 277, 278, 279, 284, 317, 339]);

  function decode(bytes) {
    if (!(bytes instanceof Uint8Array) || bytes.length < 8 || bytes.length > 20 * 1024 * 1024) return null;
    const little = bytes[0] === 73;
    if ((!little && bytes[0] !== 77) || bytes[0] !== bytes[1]) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    const u16 = p => view.getUint16(p, little);
    const u32 = p => view.getUint32(p, little);
    const ifd = u32(4);
    if (u16(2) !== 42 || ifd < 8 || ifd + 2 > bytes.length) return null;
    const entries = u16(ifd);
    const end = ifd + 2 + entries * 12 + 4;
    if (end > bytes.length) return null;

    const fields = new Map();
    const ranges = [[0, 8], [ifd, end]];
    for (let p = ifd + 2; p < end - 4; p += 12) {
      const tag = u16(p);
      if (!tags.has(tag)) continue;
      const type = u16(p + 2);
      const count = u32(p + 4);
      const limit = tag === 273 || tag === 279 ? maxSide : tag === 258 || tag === 339 ? 3 : 1;
      if (fields.has(tag) || !count || count > limit || (type !== 3 && type !== 4)) return null;
      const size = type === 3 ? 2 : 4;
      const length = size * count;
      const offset = length <= 4 ? p + 8 : u32(p + 8);
      if (offset + length > bytes.length) return null;
      if (length > 4) ranges.push([offset, offset + length]);
      const read = size === 2 ? u16 : u32;
      fields.set(tag, Array.from({length: count}, (_, i) => read(offset + i * size)));
    }

    const scalar = (tag, fallback) => fields.get(tag)?.[0] ?? fallback;
    const width = scalar(256), height = scalar(257);
    if (!width || !height || width > maxSide || height > maxSide || width * height > 8 * 1024 * 1024) return null;
    // Compression, fill order, orientation, planar configuration and predictor.
    if ([259, 266, 274, 284, 317].some(tag => scalar(tag, 1) !== 1)) return null;
    const photo = scalar(262);
    const samples = scalar(277, 1);
    if (![0, 1, 2].includes(photo) || samples !== (photo === 2 ? 3 : 1)) return null;
    const bits = fields.get(258);
    const format = fields.get(339);
    if (!bits || bits.length !== samples || ![8, 16].includes(bits[0]) || bits.some(b => b !== bits[0])) return null;
    if (format && (format.length !== samples || format.some(f => f !== 1))) return null;

    const rows = scalar(278, height);
    const offsets = fields.get(273), counts = fields.get(279);
    if (!rows || offsets?.length !== Math.ceil(height / rows) || counts?.length !== offsets.length) return null;
    const step = bits[0] / 8;
    const rowBytes = width * samples * step;
    for (let i = 0; i < offsets.length; i++) {
      const length = Math.min(rows, height - i * rows) * rowBytes;
      if (counts[i] !== length || offsets[i] + length > bytes.length) return null;
      ranges.push([offsets[i], offsets[i] + length]);
    }
    // Validate all strip extents before allocating pixels. Physical strip order can vary.
    ranges.sort((a, b) => a[0] - b[0]);
    if (ranges.some(([start], i) => i && start < ranges[i - 1][1])) return null;

    const rgba = new Uint8ClampedArray(width * height * 4);
    const sample = step === 1 ? p => bytes[p] : p => Math.round(u16(p) / 257);
    let dest = 0;
    for (let i = 0; i < offsets.length; i++) {
      const stop = offsets[i] + counts[i];
      for (let p = offsets[i]; p < stop; p += step * samples) {
        const first = sample(p);
        const gray = photo === 0 ? 255 - first : first;
        rgba[dest++] = gray;
        rgba[dest++] = samples === 3 ? sample(p + step) : gray;
        rgba[dest++] = samples === 3 ? sample(p + 2 * step) : gray;
        rgba[dest++] = 255;
      }
    }
    return {width, height, rgba};
  }

  globalThis.PhiFilesTiff = Object.freeze({decode});
})();
