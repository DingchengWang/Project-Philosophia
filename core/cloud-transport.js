// A versioned encrypted schedule plus immutable, separately encrypted attachments.
// No persistent state or retries here. After a lost PUT response the caller
// must read again before deciding whether another write is necessary.
(function (root) {
  'use strict';

  const limit = 1024 * 1024;
  const messages = {
    config: '请检查仓库、分支、文件路径和访问令牌。',
    denied: '无法访问指定仓库或分支，请检查仓库地址和令牌的内容权限。',
    public: '目标仓库不是私有仓库，已停止同步。',
    identity: '目标仓库与配置不一致，已停止同步。',
    conflict: '云端版本已改变，请重新读取后再同步。',
    rate: 'GitHub 要求稍后重试。',
    offline: '连接中断，请恢复联网后重新检查云端版本。',
    aborted: '同步已取消。',
    too_large: '同步文件必须小于 1 MiB。',
    invalid_response: '无法确认 GitHub 返回的仓库或文件信息。',
    http: 'GitHub 暂时无法完成此请求。'
  };

  // Never pass an upstream exception, body, token or URL to UI or logs.
  function fail(code, status = 0, retryAfterMs) {
    const error = Object.assign(new Error(messages[code]), { code, status });
    if (retryAfterMs !== undefined) error.retryAfterMs = retryAfterMs;
    throw error;
  }

  function checkAbort(signal, cause) {
    if (signal?.aborted || cause?.name === 'AbortError') fail('aborted');
  }

  const validSha = value => typeof value === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(value);
  const validTag = value => typeof value === 'string' && /^(?:W\/)?"[!#-~]{0,256}"$/.test(value);

  function encode(text) {
    if (typeof text !== 'string' || !text) fail('config');
    if (text.length >= limit) fail('too_large');
    const bytes = new TextEncoder().encode(text);
    if (bytes.length >= limit) fail('too_large');
    // Keep each argument list small on mobile WebKit.
    let binary = '';
    for (let i = 0; i < bytes.length; i += 16384) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
    }
    return btoa(binary);
  }

  function decode(file) {
    if (file.size >= limit || file.encoding === 'none') fail('too_large', 200);
    if (file.encoding !== 'base64' || typeof file.content !== 'string') fail('invalid_response', 200);
    const content = file.content.replace(/[\r\n]/g, '');
    if (content.length > Math.ceil(limit / 3) * 4) fail('too_large', 200);
    let binary;
    try { binary = atob(content); } catch { fail('invalid_response', 200); }
    if (binary.length >= limit) fail('too_large', 200);
    if (!binary || btoa(binary) !== content || (file.size !== undefined && file.size !== binary.length)) {
      fail('invalid_response', 200);
    }
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
    catch { fail('invalid_response', 200); }
  }

  async function body(response, signal, optional = false) {
    let value;
    try { value = await response.json(); }
    catch (cause) {
      checkAbort(signal, cause);
      if (!optional) fail(cause?.name === 'TypeError' ? 'offline' : 'invalid_response', response.status);
    }
    checkAbort(signal);
    return value;
  }

  function delay(headers) {
    const after = headers.get('retry-after');
    const reset = headers.get('x-ratelimit-reset');
    const exhausted = headers.get('x-ratelimit-remaining') === '0';
    const now = Date.now();
    let wait = null;
    if (/^\d{1,10}$/.test(after)) wait = Number(after) * 1000;
    else if (after?.endsWith(' GMT') && Number.isFinite(Date.parse(after))) {
      wait = Math.max(0, Date.parse(after) - now);
    }
    // Respect both instructions when the primary quota is also exhausted.
    if (exhausted && /^\d{1,11}$/.test(reset) && Number(reset) * 1000 > now) {
      wait = Math.max(wait ?? 0, Number(reset) * 1000 - now);
    }
    return { wait, exhausted };
  }

  async function httpError(response, signal, writing, creatingMedia = false) {
    const { status, headers } = response;
    if (status === 403 || status === 429 || status === 503) {
      const { wait, exhausted } = delay(headers);
      const msg = status === 403 && wait === null && !exhausted ? (await body(response, signal, true))?.message : null;
      if (wait !== null || status === 429 || (status === 403 &&
          (exhausted || (typeof msg === 'string' && /rate limit/i.test(msg))))) {
        fail('rate', status, wait ?? 60000);
      }
    }
    if (status === 401 || status === 403 || status === 404) fail('denied', status);
    if (writing && status === 409) fail('conflict', status);
    if (writing && status === 422) {
      const detail = await body(response, signal, true);
      if(creatingMedia&&Array.isArray(detail?.errors)&&detail.errors.some(x=>
          x?.code==='already_exists'&&['path','sha'].includes(x?.field)))fail('conflict',status);
      // A concurrent create can cause "sha wasn't supplied". A different
      // validation error does not mean another device won a race.
      if ((typeof detail?.message==='string' && /\bsha\b/i.test(detail.message)) ||
          (Array.isArray(detail?.errors) && detail.errors.some(item => item?.field === 'sha'))) {
        fail('conflict', status);
      }
    }
    fail('http', status);
  }

  function create({ owner, repo, token, repoId, branch = 'main', path = 'state/board.json', fetch: send = root.fetch } = {}) {
    if (typeof owner !== 'string' || !/^[a-z0-9_-]+$/i.test(owner) ||
        typeof repo !== 'string' || !/^[a-z0-9_.-]+$/i.test(repo) || repo === '.' || repo === '..' ||
        (repoId !== undefined && (!Number.isSafeInteger(repoId) || repoId < 1)) ||
        typeof token !== 'string' || !/^[!-~]+$/.test(token) || typeof send !== 'function' ||
        typeof path !== 'string' || /[\\\x00-\x1f\x7f]/.test(path) ||
        path.split('/').some(part => !part || part === '.' || part === '..') ||
        typeof branch !== 'string' || /[\\\x00-\x20\x7f~^:?*\[]|\.\.|@\{|^-|\.$/.test(branch) ||
        branch.split('/').some(part => !part || part.startsWith('.') || part.endsWith('.lock'))) {
      fail('config');
    }
    const base = 'https://api.github.com/repos/' + owner + '/' + repo;
    let fileURL, ref;
    try {
      fileURL = base + '/contents/' + path.split('/').map(encodeURIComponent).join('/');
      ref = encodeURIComponent(branch);
    } catch { fail('config'); }

    // Use GitHub's browser CORS header set. No cookies, referrer, cache,
    // redirects, download_url, or subsequent requests to a server-provided URL.
    async function request(url, signal, accepted, { etag, payload, raw = false, creatingMedia = false } = {}) {
      checkAbort(signal);
      const headers = { Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', Authorization: 'Bearer ' + token };
      const init = {
        method: payload ? 'PUT' : 'GET', headers, signal, mode: 'cors',
        cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer'
      };
      if (etag) headers['If-None-Match'] = etag;
      if (payload) {
        headers['Content-Type'] = 'application/json';
        init.body = JSON.stringify(payload);
      }
      let response;
      try { response = await send.call(root, url, init); }
      catch (cause) {
        checkAbort(signal, cause);
        fail('offline');
      }
      checkAbort(signal);
      if (!response || !Number.isInteger(response.status)) fail('invalid_response');
      if (response.redirected || (response.status >= 300 && response.status < 400 && response.status !== 304)) {
        fail('identity', response.status);
      }
      if (!accepted.includes(response.status)) await httpError(response, signal, !!payload, creatingMedia);
      return response;
    }

    // Revalidate immediately before each operation. An earlier successful
    // connection must never authorize a later write to a newly public repo.
    async function metadata(signal) {
      const data = await body(await request(base, signal, [200]), signal);
      if (data?.private === false || ['public', 'internal'].includes(data?.visibility)) fail('public', 200);
      if (data?.private !== true || data.visibility !== 'private' || typeof data.full_name !== 'string' ||
          typeof data.name !== 'string' || typeof data.owner?.login !== 'string') fail('invalid_response', 200);
      if (data.full_name.toLowerCase() !== (owner + '/' + repo).toLowerCase() ||
          data.name.toLowerCase() !== repo.toLowerCase() || data.owner.login.toLowerCase() !== owner.toLowerCase() ||
          (repoId !== undefined && data.id !== repoId)) fail('identity', 200);
      repoId = data.id;
      return data;
    }

    async function verify({ signal } = {}) {
      const data = await metadata(signal);
      return { private: true, owner: data.owner.login, repo: data.name };
    }

    // Metadata access alone doesn't imply Contents access. Require a readable
    // branch, or an empty branch list for a fresh repository's default branch.
    async function missing(data, signal) {
      const response = await request(base + '/branches/' + ref, signal, [200, 404]);
      if (response.status === 200) {
        const info = await body(response, signal);
        if (info?.name !== branch) fail('identity', 200);
      } else {
        if (data.default_branch !== branch) fail('denied', 404);
        const list = await body(await request(base + '/branches?per_page=1', signal, [200]), signal);
        if (!Array.isArray(list)) fail('invalid_response', 200);
        if (list.length) fail('denied', 404);
      }
      return { missing: true };
    }

    async function read({ signal, etag } = {}) {
      if (etag && !validTag(etag)) fail('config');
      const data = await metadata(signal);
      const response = await request(fileURL + '?ref=' + ref, signal, [200, 304, 404], { etag });
      if (response.status === 404) return missing(data, signal);
      if (response.status === 304) {
        if (!etag) fail('invalid_response', 304);
        return { unchanged: true };
      }
      const file = await body(response, signal);
      if (file?.type !== 'file' || !validSha(file.sha) || (file.path !== undefined && file.path !== path)) {
        fail('invalid_response', 200);
      }
      const tag = response.headers.get('etag');
      return { sha: file.sha, text: decode(file), etag: validTag(tag) ? tag : null };
    }

    // Only list commits that actually include this board. Pin subsequent
    // pages to the initial tip so another device can keep editing meanwhile.
    async function history({page=1,anchor='',signal}={}){
      if(!Number.isSafeInteger(page)||page<1||anchor&&!validSha(anchor))fail('config');
      await metadata(signal);
      const query=new URLSearchParams({sha:anchor||branch,path,per_page:'12',page:String(page)});
      const response=await request(base+'/commits?'+query.toString(),signal,[200]);
      const rows=await body(response,signal);
      if(!Array.isArray(rows)||rows.length>12)fail('invalid_response');
      const items=rows.map(x=>{
        const at=x?.commit?.committer?.date;
        if(!validSha(x?.sha)||typeof at!=='string'||!Number.isFinite(Date.parse(at)))fail('invalid_response');
        return {sha:x.sha,at};
      });
      const links=response.headers.get('link');
      return {items,more:items.length===12&&(links===null||/rel="next"/i.test(links))};
    }
    async function readAt({sha,signal}={}){
      if(!validSha(sha))fail('config');
      await metadata(signal);
      const response=await request(fileURL+'?ref='+sha,signal,[200,404]);
      if(response.status===404)fail('missing',404);
      const row=await body(response,signal);
      if(row?.type!=='file'||!validSha(row.sha)||row.path!==path)fail('invalid_response');
      return {sha:row.sha,text:decode(row)};
    }
    async function write({ text, sha, signal, beforePut } = {}) {
      checkAbort(signal);
      if (sha != null && !validSha(sha)) fail('config');
      const payload = { message: 'Update encrypted snapshot', branch, content: encode(text) };
      if (sha != null) payload.sha = sha;
      try { await writable(signal); if(beforePut)await beforePut();checkAbort(signal); } catch (error) { error.beforeWrite = true; throw error; }
      const response = await request(fileURL, signal, [200, 201], { payload });
      const file = (await body(response, signal))?.content;
      if (!validSha(file?.sha) || (file.path !== undefined && file.path !== path)) {
        fail('invalid_response', response.status);
      }
      return { sha: file.sha };
    }


    const maxMedia = 20 * 1024 * 1024 + 28;
    function mediaPath(id) {
      if (typeof id !== 'string' || !/^[a-f0-9]{32}$/.test(id)) fail('config');
      return 'media/' + id + '.bin';
    }
    async function writable(signal) {
      const repo = await metadata(signal);
      if (repo.archived || repo.disabled || repo.permissions?.push === false) fail('denied', 200);
    }
    async function readMedia({id, signal} = {}) {
      const item = mediaPath(id);
      const repo = await metadata(signal);
      const response = await request(base + '/contents/' + item + '?ref=' + ref, signal, [200,404], {raw:true});
      if (response.status === 404) {
        await missing(repo, signal);
        return null;
      }
      // The network length may describe a compressed transfer. Bound decoded bytes below.
      let bytes;
      try {
        if (response.body?.getReader) {
          const reader = response.body.getReader(), parts=[];
          let n=0;
          try {
            for (;;) {
              checkAbort(signal);
              const {done,value} = await reader.read();
              if (done) break;
              n+=value.byteLength;
              if (n>maxMedia) { void reader.cancel().catch(()=>{}); fail('too_large',200); }
              parts.push(value);
            }
          } finally { reader.releaseLock(); }
          bytes=new Uint8Array(n);
          let i=0;
          for(const part of parts){bytes.set(part,i);i+=part.byteLength;}
        } else bytes=new Uint8Array(await response.arrayBuffer());
      } catch (error) {
        checkAbort(signal,error);
        if(error.code==='too_large')throw error;
        fail('offline');
      }
      checkAbort(signal);
      if(bytes.byteLength>maxMedia) fail('too_large',200);
      if(bytes.byteLength<28) fail('integrity',200);
      return bytes;
    }
    async function writeMedia({id,bytes,signal,beforePut} = {}) {
      const item=mediaPath(id);
      checkAbort(signal);
      if(!(bytes instanceof Uint8Array)||bytes.length<28)fail('config');
      if(bytes.length>maxMedia)fail('too_large');
      // Whole three-byte groups make each intermediate Base64 block complete.
      const encoded=[];
      for(let p=0;p<bytes.length;p+=12288)encoded.push(btoa(String.fromCharCode(...bytes.subarray(p,p+12288))));
      await writable(signal);
      const payload={message:'Store encrypted attachment',branch,content:encoded.join('')};
      if(beforePut)await beforePut();
      const res=await request(base+'/contents/'+item,signal,[201],{payload,creatingMedia:true});
      const result=(await body(res,signal))?.content;
      if(!validSha(result?.sha)||result.path!==item)fail('invalid_response',res.status);
    }
    return Object.freeze({ verify, read, write, readMedia, writeMedia, history, readAt });
  }

  root.PhiCloudTransport = Object.freeze({ create });
})(globalThis);
