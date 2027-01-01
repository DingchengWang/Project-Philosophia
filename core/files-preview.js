(() => {
  'use strict';

  const TEXT_LIMIT = 64 * 1024;
  const GLYPH_HINT = '浏览器无法预览这枚自定义表情。若原文同一行有 PNG 图片，可打开查看，也可下载原件。';
  const downloads = new Map();
  let host = null, image = null, imageURL = null;

  function clearImage() {
    if (!image) return;
    image.onerror = null;
    image.removeAttribute('src');
    image.removeAttribute('alt');
    URL.revokeObjectURL(imageURL);
    image = imageURL = null;
  }

  function clearPreview() {
    clearImage();
    if (!host) return;
    const canvas = host.querySelector('canvas');
    if (canvas) canvas.width = canvas.height = 0;
    host.replaceChildren();
    host = null;
  }

  function release(url) {
    clearTimeout(downloads.get(url));
    downloads.delete(url);
    URL.revokeObjectURL(url);
  }

  function clear() {
    clearPreview();
    for (const url of downloads.keys()) release(url);
  }

  function info(message) {
    const p = document.createElement('p');
    p.className = 'files-preview-info';
    p.textContent = message;
    host.append(p);
  }

  // Only these signatures may supply a URL to an image element. The original
  // filename and client-provided MIME type are never used as a Blob type.
  function rasterType(header, bytes) {
    if (header.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
    if (header.startsWith('\xff\xd8\xff')) return 'image/jpeg';
    if (/^GIF8[79]a/.test(header)) return 'image/gif';
    if (header.startsWith('RIFF') && header.slice(8, 12) === 'WEBP') return 'image/webp';
    // MP4 shares the ftyp box. Require an image brand at the start of a
    // complete box, never a loose match elsewhere in the file.
    if (header.slice(4, 8) !== 'ftyp') return;
    const size = new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0);
    if (size < 16 || size > bytes.length || size % 4) return;
    const brand = header.slice(8, 12);
    if (brand === 'avif' || brand === 'avis') return 'image/avif';
    if (brand === 'heic' || brand === 'heix') return 'image/heic';
    if (brand === 'mif1') return 'image/heif';
  }

  function imageError(adaptive) {
    if (this !== image) return;
    clearImage();
    host.replaceChildren();
    info(adaptive ? GLYPH_HINT : '无法显示这张图片，请下载原件查看。');
  }

  function showTiff(name, bytes) {
    const frame = globalThis.PhiFilesTiff?.decode(bytes);
    if (!frame) {
      info('无法预览这种 TIFF，请下载原件查看。');
      return;
    }
    const {width, height, rgba} = frame;
    const canvas = document.createElement('canvas');
    canvas.className = 'files-preview-image';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', name);
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return info('当前设备无法绘制 TIFF，请下载原件查看。');
    context.putImageData(new ImageData(rgba, width, height), 0, 0);
    host.append(canvas);
    info('TIFF · 仅预览第一页，按每通道 8 位显示。请下载原件查看完整内容。');
  }

  function showText(bytes) {
    const truncated = bytes.length > TEXT_LIMIT;
    // A multibyte character spanning the cutoff stays in the decoder.
    const decoder = new TextDecoder('utf-8', {fatal: true});
    let text;
    try {
      text = decoder.decode(bytes.subarray(0, TEXT_LIMIT), {stream: truncated});
    } catch (error) {
      if (!(error instanceof TypeError)) throw error;
      info('无法按 UTF-8 读取文本，请下载原件查看。');
      return;
    }
    if (/[\x00-\x08\x0e-\x1f]/.test(text)) {
      info('无法按纯文本显示，请下载原件查看。');
      return;
    }
    const pre = document.createElement('pre');
    pre.className = 'files-preview-text';
    pre.tabIndex = 0;
    pre.textContent = text;
    host.append(pre);
    if (truncated) info('仅预览前 64 KiB，请下载原件查看全文。');
  }

  function show(element, meta, bytes) {
    clearPreview();
    host = element;
    host.replaceChildren();
    if (!bytes.length) return info('这是一个空文件。');
    const header = String.fromCharCode(...bytes.subarray(0, 12));
    const type = rasterType(header, bytes);
    const adaptive = meta.type === 'image/x-apple-adaptive-glyph';
    const pdf = /^%PDF-(\d\.\d)(?:[\r\n ]|$)/.exec(header);
    try {
      if (type) {
        imageURL = URL.createObjectURL(new Blob([bytes], {type}));
        image = document.createElement('img');
        image.className = 'files-preview-image';
        image.alt = meta.name;
        image.decoding = 'async';
        image.onerror = imageError.bind(image, adaptive);
        image.src = imageURL;
        host.append(image);
      } else if (header.startsWith('II*\0') || header.startsWith('MM\0*')) {
        showTiff(meta.name, bytes);
      } else if (pdf) {
        info(`PDF ${pdf[1]} · ${bytes.length.toLocaleString('zh-CN')} 字节。请下载原件，在本机打开 PDF 查看正文。`);
      } else if (adaptive) {
        info(GLYPH_HINT);
      } else if (/^(?:text\/|application\/json\b)/i.test(meta.type) ||
                 /\.(?:txt|md|csv|tsv|json|log)$/i.test(meta.name)) {
        showText(bytes);
      } else {
        info('暂不支持预览这种格式，请下载原件查看。');
      }
    } catch (error) {
      clearImage();
      host.replaceChildren();
      if (!(error instanceof DOMException || error instanceof RangeError)) throw error;
      info('预览失败，请下载原件查看。');
    }
  }

  function download(meta, bytes) {
    const a = document.createElement('a');
    if (!('download' in a)) throw new Error('请使用支持下载文件的浏览器。');
    a.download = globalThis.PhiFilesMeta.name(meta.name);
    a.hidden = true;
    const url = URL.createObjectURL(new Blob([bytes], {type: 'application/octet-stream'}));
    a.href = url;
    // Let the browser start reading the original bytes before revoking the URL.
    // Locking also revokes every outstanding download immediately.
    downloads.set(url, setTimeout(() => release(url), 60_000));
    try {
      document.body.append(a);
      a.click();
    } catch (error) {
      release(url);
      throw error;
    } finally {
      a.remove();
    }
  }

  globalThis.PhiFilesPreview = Object.freeze({show, clear, download});
})();
