(function(){
  'use strict';

  // Both initial pairing and replacing an authorization use the same
  // encrypted .phipair envelope. Only a user paste or file choice can supply it.
  const pasted=new WeakMap();
  const hint='粘贴 Mac 生成的加密配对码';
  function source(){
    return `<div class="pair-source">
      <div class="pair-head">
        <label for="pair-code">加密配对码</label>
        <label class="pair-file">${PhiIcon('folder',16)}<span>改用文件</span>
          <input type="file" name="file" aria-label="选择 .phipair 配对文件">
        </label>
      </div>
      <div class="pair-wrap">
        <input type="text" name="paircode" id="pair-code" autocomplete="off" autocapitalize="none"
          autocorrect="off" spellcheck="false" placeholder="${hint}" enterkeyhint="next">
        <button type="button" class="pair-clear" aria-label="清除配对内容" hidden>${PhiIcon('close',16)}</button>
      </div>
      <div class="pair-feedback" role="status" aria-live="polite"></div>
    </div>`;
  }
  function decodeCode(input){
    if(typeof input!=='string'||input.length>5700)return null;
    const code=input.trim();
    if(!/^PHI1\.[A-Za-z0-9_-]+$/.test(code))return null;
    try{
      const binary=atob(code.slice(5).replace(/-/g,'+').replace(/_/g,'/'));
      if(!binary||binary.length>4096)return null;
      const text=new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(binary,x=>x.charCodeAt(0)));
      const box=JSON.parse(text);
      if(box?.format!=='philosophia-pair'||box.version!==1||
        !['iv','salt','ciphertext'].every(k=>typeof box[k]==='string'&&box[k]))return null;
      // Keep original bytes. The box reader verifies fields and authenticates the ciphertext.
      return text;
    }catch{return null}
  }
  function bindSource(form){
    const {file,pass,paircode:box}=form.elements;
    const clear=form.querySelector('.pair-clear'),message=form.querySelector('.pair-feedback');
    const choose=form.querySelector('.pair-file span');
    function reset(){
      file.value='';pasted.delete(form);
      box.value='';box.placeholder=hint;box.classList.remove('pair-ready');
      clear.hidden=true;choose.textContent='改用文件';message.textContent='';
      const warning=form.querySelector('[role=alert]');
      if(warning){warning.textContent='';if(warning.classList.contains('error'))warning.hidden=true;}
    }
    function accept(kind){
      box.placeholder=kind==='file'?'已选择配对文件':'已粘贴加密配对码';
      box.classList.add('pair-ready');clear.hidden=false;
      choose.textContent=kind==='file'?'重新选择':'改用文件';
      if(!pass.value)pass.focus();
    }
    function paste(value){
      const text=decodeCode(value);reset();
      if(!text){
        message.textContent=/^\s*(?:github_pat_|gh[pousr]_)/i.test(value)
          ?'GitHub 令牌只粘贴到 Mac 工具里。请在这里粘贴工具生成的加密配对码。'
          :'未识别配对码。请在 Mac 工具中重新复制，或改用 .phipair 文件。';
        return;
      }
      pasted.set(form,text);accept('code');
    }
    box.addEventListener('paste',event=>{
      if(!event.clipboardData)return;
      const input=event.clipboardData.getData('text/plain');
      if(!input)return;
      event.preventDefault();paste(input);
    });
    // Also handle OS text replacement, accessibility tools and drag-in text.
    box.addEventListener('input',()=>{if(box.value)paste(box.value);else reset();});
    file.addEventListener('change',()=>{
      if(!file.files.length)return;
      pasted.delete(form);box.value='';message.textContent='';
      const warning=form.querySelector('[role=alert]');
      if(warning)warning.textContent='';
      if(file.files[0].size>4096||!file.files[0].size){
        reset();message.textContent='请选择 Mac 工具生成的 .phipair 文件。';return;
      }
      accept('file');
    });
    clear.addEventListener('click',()=>{reset();box.focus()});
    return reset;
  }
  async function readSource(form){
    const selected=form.elements.file.files[0];
    if(selected){
      if(!selected.size||selected.size>4096)throw new Error('请选择有效的 .phipair 配对文件。');
      try{return await selected.text()}catch{throw new Error('无法读取配对文件，请重新选择。')}
    }
    const text=pasted.get(form);
    if(!text)throw new Error('请粘贴加密配对码，或选取 .phipair 文件。');
    return text;
  }

  // With no other field focused, a deliberate Command-V on this screen
  // accepts the encrypted code. Never poll the clipboard or intercept editors.
  document.addEventListener('paste',event=>{
    if(event.defaultPrevented||event.target?.closest?.('input,textarea,select,[contenteditable]'))return;
    const form=document.querySelector('#pair-form, #renew-form');
    if(!form||form.inert||form.elements.paircode.disabled)return;
    const value=event.clipboardData?.getData('text/plain');
    if(!value?.trim().startsWith('PHI1.'))return;
    event.preventDefault();
    const box=form.elements.paircode;
    box.value=value;
    box.dispatchEvent(new Event('input',{bubbles:true}));
  });

  function start({host,connect,preview}){
    const installed=globalThis.navigator?.standalone===true ||
      globalThis.matchMedia?.('(display-mode: standalone)').matches===true;
    const root=document.createElement('main');
    root.className='welcome';
    // Only static copy and local icons enter the template. File contents stay out of the DOM.
    root.innerHTML=`
      <div class="welcome-sheet">
        <div class="welcome-cover">
          <header class="welcome-brand">
            <img src="./assets/brand.svg" width="43" height="43" alt="">
            <strong lang="el">Φιλοσοφία</strong>
            <span>个人日程</span>
          </header>
          <figure class="welcome-week" aria-label="虚构的六月日程示例">
            <figcaption><b>6 月</b><span>示例日程</span></figcaption>
            <div class="welcome-days">
              <span>一<b>14</b></span><span>二<b>15</b></span><span class="chosen">三<b>16</b></span>
              <span>四<b>17</b></span><span>五<b>18</b></span><span>六<b>19</b></span><span>日<b>20</b></span>
            </div>
            <div class="welcome-tasks">
              <p>${PhiIcon('done',17)}<time>08:00</time><span>沿河散步</span></p>
              <p>${PhiIcon('clock',17)}<time>10:30</time><span>整理读书笔记</span></p>
              <p>${PhiIcon('clock',17)}<time>16:00</time><span>去图书馆还书</span></p>
            </div>
          </figure>
        </div>
        <section class="welcome-setup" aria-labelledby="pair-heading">
          <div class="welcome-title"><h1 id="pair-heading">配对此设备</h1><span>测试版 · 仅用虚构数据</span></div>
          <p class="welcome-intro"></p>
          <details>
            <summary>首次使用与获取配对码${PhiIcon('down',16)}</summary>
            <ol>
              <li>用 Safari 添加到主屏幕或程序坞，从新图标打开。</li>
              <li>运行 Mac 上的「配置测试设备.command」。新授权预选 No expiration（永不过期）。仅选择 Philosophia-Sync-Test，确认 Contents 可读写。</li>
              <li>将令牌粘贴到 Mac 工具，设置一次配对密码，工具会复制加密配对码。</li>
              <li>三台设备共用一份配对码。剪贴板失效时，重开工具选「复制配对码」。也可选「显示文件」，隔空投送 .phipair 文件。</li>
            </ol>
          </details>
          <form id="pair-form" method="post" autocomplete="off" novalidate>
            ${source()}
            <label class="welcome-pass">配对密码
              <input name="pass" type="password" required autocomplete="off" autocorrect="off"
                autocapitalize="none" spellcheck="false" placeholder="输入在 Mac 工具中设置的密码" enterkeyhint="go">
            </label>
            <label class="welcome-trust">
              <input name="trust" type="checkbox" aria-describedby="pair-trust-note">
              <span>信任此设备，下次自动打开</span>
            </label>
            <p id="pair-trust-note">仅在个人设备上勾选。否则重开时需用配对密码解锁。</p>
            <p class="welcome-error" role="alert"></p>
            <button class="primary" type="submit"><span>配对并打开日程</span>${PhiIcon('arrow',18)}</button>
            <button type="button" data-welcome="preview">试用示例日程<small>仅本次有效</small></button>
          </form>
        </section>
      </div>`;
    const form=root.querySelector('#pair-form');
    const {file,pass,trust}=form.elements;
    const resetSource=bindSource(form);
    const submit=form.querySelector('[type="submit"] span');
    const demo=form.querySelector('[data-welcome="preview"]');
    const error=form.querySelector('.welcome-error');
    root.querySelector('.welcome-intro').textContent=installed
      ?'粘贴配对码，输入密码。每台设备只需配对一次。'
      :'建议先添加到主屏幕或程序坞，再从图标打开并配对。';
    trust.checked=installed;
    root.querySelector('#pair-trust-note').textContent=installed?
      '已预选自动打开。共用设备请取消勾选。':'只在自己的设备上勾选。未勾选时，重开需输入密码。';
    let pending=false,closed=false;

    function busy(value){
      pending=value;
      form.setAttribute('aria-busy',String(value));
      for(const field of form.elements)field.disabled=value;
    }
    async function pair(event){
      event.preventDefault();
      event.stopPropagation();
      if(closed||pending)return;
      const password=pass.value;
      if(!file.files.length&&!pasted.has(form)){
        error.textContent='请粘贴加密配对码或选取配对文件。';
        form.elements.paircode.focus();return;
      }
      if(!password){error.textContent='请输入配对密码。';pass.focus();return;}
      pass.value='';error.textContent='';
      busy(true);
      submit.textContent='正在配对…';
      try{
        const text=await readSource(form);
        if(closed||!host.contains(root))return;
        await connect({text,password,trust:trust.checked});
      }catch(err){
        if(!closed)error.textContent=err?.message||'未能配对，请重试。';
      }finally{
        if(!closed){
          busy(false);
          submit.textContent='配对并打开日程';
          if(error.textContent)pass.focus();
        }
      }
    }
    async function tryDemo(){
      if(closed||pending)return;
      pass.value='';resetSource();
      busy(true);
      try{await preview();}
      catch{if(!closed)error.textContent='无法打开示例日程，请重试。';}
      finally{if(!closed)busy(false);}
    }
    function close(){
      closed=true;
      resetSource();
      form.removeEventListener('submit',pair);
      demo.removeEventListener('click',tryDemo);
      file.value=pass.value='';
      trust.checked=false;
      root.remove();
    }
    form.addEventListener('submit',pair);
    demo.addEventListener('click',tryDemo);
    host.replaceChildren(root);
    return {close};
  }

  globalThis.PhiWelcome=Object.freeze({start,source,bindSource,readSource,decodeCode});
})();
