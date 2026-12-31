// Only the caller adds metadata to the board, after the local write commits.
(() => {
  'use strict';

  const messages = {
    file_size: '单个附件不能超过 20 MiB。',
    file_read: '无法读取所选文件，请重新选择。',
    file_storage: '无法读写本机附件。',
    integrity: '附件或密钥未通过验证。',
    aborted: '已取消导入附件。'
  };
  class ImportError extends Error {
    constructor(code) {
      super(messages[code]);
      this.code = code;
    }
  }

  async function prepare(file, state, signal, store = globalThis.PhiFilesStore, onFresh) {
    const M = globalThis.PhiFilesMeta, C = globalThis.PhiFilesCrypto;
    function checkAbort() {
      if (signal?.aborted) throw new ImportError('aborted');
    }

    let bytes, verified, failure = 'file_read';
    try {
      checkAbort();
      const size = file.size;
      if (!Number.isSafeInteger(size) || size < 0 || size > M.limit) throw new ImportError('file_size');
      const buffer = await file.arrayBuffer();
      if (Object.prototype.toString.call(buffer) !== '[object ArrayBuffer]') throw new ImportError('file_read');
      bytes = new Uint8Array(buffer);
      checkAbort();
      if (bytes.length > M.limit) throw new ImportError('file_size');
      if (bytes.length !== size) throw new ImportError('file_read');

      failure = 'integrity';
      const hash = await C.hash(bytes);
      checkAbort();
      const files = state?.files ?? {};
      const previous = Object.values(files).find(item => item.size === size && item.hash === hash);
      let meta;
      if (previous) {
        M.check(previous);
        if (files[previous.id] !== previous) throw new ImportError('integrity');
        meta = {...previous, links: {...previous.links}};
        // open authenticates the ciphertext and checks the plaintext length and hash.
        try {
          failure = 'file_storage';
          const cached = await store.get(meta.id);
          checkAbort();
          if (cached !== null) {
            failure = 'integrity';
            verified = await C.open(meta, cached);
            checkAbort();
            return {meta, duplicate: true};
          }
        } catch (error) {
          checkAbort();
          // Repair only known corruption. A storage failure must not trigger a write.
          if (error?.code !== 'integrity') throw error;
        }
      } else {
        meta = {
          id: C.id(), key: C.key(), hash, size, name: M.name(file.name), type: M.type(file.type),
          added: Date.now(), links: {}
        };
        M.check(meta);
        if (Object.hasOwn(files, meta.id)) throw new ImportError('integrity');
      }

      failure = 'integrity';
      const cipher = await C.seal(meta, bytes);
      checkAbort();
      failure = 'file_storage';
      if (!previous && typeof onFresh === 'function') {
        if (!await store.add(meta.id, cipher, signal)) throw new ImportError('integrity');
        // Record a committed insert even when cancellation raced the transaction.
        // Its IV lets the caller distinguish this copy from a later replacement.
        onFresh(meta.id, cipher.slice(0, 12));
      } else {
        await store.put(meta.id, cipher, signal);
      }
      checkAbort();
      return {meta, duplicate: Boolean(previous)};
    } catch (error) {
      if (signal?.aborted || error?.name === 'AbortError') throw new ImportError('aborted');
      if (error instanceof ImportError) throw error;
      throw new ImportError(failure);
    } finally {
      verified?.fill(0);
      bytes?.fill(0);
    }
  }

  globalThis.PhiFilesImport = Object.freeze({prepare});
})();
