(function(){
  'use strict';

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
            <summary>如何安装并获取配对文件？${PhiIcon('down',16)}</summary>
            <ol>
              <li>用 Safari 打开本页。iPhone 或 iPad 点“分享” → “添加到主屏幕”。Mac 选“文件” → “添加到程序坞”。从新图标打开应用。</li>
              <li>在 Mac 上运行“配置测试设备.command”，仅授权一个测试仓库，设置配对密码并生成加密的 .phipair 文件。</li>
              <li>用隔空投送（AirDrop）把文件发到 iPhone 或 iPad，存入“文件”。在 Mac 上配对可直接选本机文件。</li>
              <li>点“选择文件”，选取 .phipair 文件，再输入配对密码。无需扫码。</li>
            </ol>
          </details>
          <form id="pair-form" method="post" autocomplete="off" novalidate>
            <label class="welcome-pick">
              ${PhiIcon('folder',20)}<span>.phipair 配对文件</span><b>选择文件</b>
              <input name="file" type="file" required aria-label="选择 .phipair 配对文件">
            </label>
            <label class="welcome-pass">配对密码
              <input name="pass" type="password" required autocomplete="off" autocorrect="off"
                autocapitalize="none" spellcheck="false" placeholder="输入生成配对文件时设置的密码">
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
    const pick=root.querySelector('.welcome-pick');
    const submit=form.querySelector('[type="submit"] span');
    const demo=form.querySelector('[data-welcome="preview"]');
    const error=form.querySelector('.welcome-error');
    root.querySelector('.welcome-intro').textContent=installed
      ?'选择 Mac 生成的加密配对文件，输入配对密码。'
      :'请先用 Safari 添加到主屏幕（iPhone、iPad）或程序坞（Mac），再从图标打开应用并配对。';
    trust.checked=false;
    let pending=false,closed=false;

    function updateFile(){
      const chosen=!!file.files.length;
      pick.querySelector('span').textContent=chosen?'已选择配对文件':'.phipair 配对文件';
      pick.querySelector('b').textContent=chosen?'重新选择':'选择文件';
      error.textContent='';
    }
    function busy(value){
      pending=value;
      form.setAttribute('aria-busy',String(value));
      for(const field of form.elements)field.disabled=value;
    }
    async function pair(event){
      event.preventDefault();
      event.stopPropagation();
      if(closed||pending)return;
      const selected=file.files[0],password=pass.value;
      pass.value='';
      if(!selected||selected.size>4096||!password){
        error.textContent=!selected?'请选择 .phipair 配对文件。':selected.size>4096
          ?'文件超过 4 KB，请重新选择配对文件。':'请输入配对密码。';
        (!selected||selected.size>4096?file:pass).focus();
        return;
      }
      error.textContent='';
      busy(true);
      submit.textContent='正在配对…';
      try{
        let text;
        try{text=await selected.text();}
        catch{error.textContent='无法读取配对文件，请重新选择。';return;}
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
      pass.value='';
      file.value='';
      updateFile();
      busy(true);
      try{await preview();}
      catch{if(!closed)error.textContent='无法打开示例日程，请重试。';}
      finally{if(!closed)busy(false);}
    }
    function close(){
      closed=true;
      file.removeEventListener('change',updateFile);
      form.removeEventListener('submit',pair);
      demo.removeEventListener('click',tryDemo);
      file.value=pass.value='';
      trust.checked=false;
      root.remove();
    }
    file.addEventListener('change',updateFile);
    form.addEventListener('submit',pair);
    demo.addEventListener('click',tryDemo);
    host.replaceChildren(root);
    return {close};
  }

  globalThis.PhiWelcome={start};
})();
