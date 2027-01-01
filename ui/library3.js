
// ---- Library actions and cross-links ----
(() => {
  'use strict';
  const H = globalThis.Phi, L = H.modules.library3 ??= {};
  const {S, D, find, input, area, select, key, idk} = H;
  const ref = id => find('refs', id);
  const row = (record, item) => record?.checklist && Object.hasOwn(record.checklist, item)
    ? record.checklist[item] : null;
  const categoryOf = record => record.category || '';
  const renameId = 'library3-rename-form', quickId = 'library3-quick-form';

  function rename(category, archived) {
    const members = S.data.refs.filter(r => categoryOf(r) === category);
    if (!members.length) return H.toast('分类已不存在，请重新选择。');
    const stored = members.filter(r => r.archived).length;
    const detail = stored ? '，包括已归档的 ' + stored + ' 份' : '';
    H.sheet('library3-rename', '重命名分类',
      input('分类名称', 'category', category, 'text', 'required') +
      '<p class="help">将同时更改此分类中的 ' + members.length + ' 份资料' + detail + '。</p>',
      {form: renameId, cls: 'dialog-compact', focus: '[name=category]', save: '重命名',
        data: key('p3', 'library3') + key('category', category) + key('archived', archived ? '1' : '0')});
  }
  function submitRename(form) {
    const before = form.dataset.category;
    const category = String(new FormData(form).get('category') || '').trim();
    if (!category || category === '全部') return H.formError('请填写具体分类，不能用「全部」作为分类。');
    if (category === before) return H.hide();
    if (!S.data.refs.some(r => categoryOf(r) === before)) return H.formError('原分类已不存在，请重新选择。');
    if (S.data.refs.some(r => categoryOf(r) === category)) return H.formError('已有同名分类，请使用其他名称。');
    // A bulk rename reorganizes the collection without changing reading order.
    const accepted = H.change('已重命名分类', data => {
      for (const record of data.refs) if (categoryOf(record) === before) record.category = category;
    });
    if (accepted) L.filterCategory(category, form.dataset.archived === '1');
  }

  function quick(id, item) {
    const record = ref(id), entry = row(record, item);
    if (!entry) return H.toast('清单项已不存在，请重新打开资料。');
    if (entry.task && find('tasks', entry.task)) return H.taskForm(entry.task);
    const options = [['', '不关联项目'], ...S.data.projects.map(p => [p.id, p.name || '未命名项目'])];
    const initial = record.project && H.proj(record.project) ? record.project : '';
    H.sheet('library3-quick', '从清单添加事项',
      area('事项名称', 'title', entry.text, 'required', 2) +
      input('计划日期', 'date', D.today(), 'date', 'required ' + H.dateAttrs) +
      select('所属项目', 'project', options, initial) +
      '<p class="help">添加后可从清单打开这条事项。清单和日程的完成状态分别记录。</p>',
      {form: quickId, cls: 'dialog-compact', save: '添加事项', data: key('p3', 'library3') + idk(id) + key('item', item)});
  }
  function submitQuick(form) {
    const {id, item} = form.dataset;
    const entry = row(ref(id), item);
    if (!entry) return H.formError('清单项已不存在，请重新打开资料。');
    if (entry.task && find('tasks', entry.task)) return H.formError('这项清单已关联日程，请从资料中打开。');
    const fields = new FormData(form);
    const text = String(fields.get('title') || ''), date = fields.get('date'), project = fields.get('project') || '';
    const title = entry.text.replace(/\r\n?/g, '\n') === text ? entry.text : text;
    if (!title.trim()) return H.formError('请填写事项名称。');
    if (!H.allowedDate(date)) return H.formError('请选择 1901 至 2199 年内的有效日期。');
    if (project && !H.proj(project)) return H.formError('项目已不存在，请重新选择。');
    // Store the link and task in one undoable commit. Editing either status
    // afterwards is independent; deleting the task allows linking a new one.
    const accepted = H.change('已添加事项并关联清单', data => {
      const record = data.refs.find(r => r.id === id);
      const task = H.makeRow({title, date, project});
      data.tasks.push(task);
      record.checklist[item].task = task.id;
      record.updated = PhiLibrary3.updated();
    });
    if (accepted) L.read(id);
  }

  function toggle(id, archive) {
    const record = ref(id);
    if (!record) return H.toast('资料已不存在。');
    const keepSheet = !archive && S.overlay === 'ref-read';
    const message = archive ? (record.archived ? '已移回资料库' : '已归档资料') :
      (record.starred ? '已取消置顶' : '已置顶资料');
    const field = archive ? 'archived' : 'starred';
    const accepted = H.change(message, data => {
      data.refs.find(r => r.id === id)[field] = !record[field];
    }, {keepSheet});
    if (accepted && keepSheet) L.refreshRead(id);
  }

  function action(a, button) {
    const {id, item, value, archived} = button.dataset;
    if (a.startsWith('library3-b-')) return L.browseAction(a, button);
    if (a.startsWith('library3-r-')) return L.readerAction(a, button);
    if (a.startsWith('library3-e-')) return L.editorAction(a, button);
    if (a.startsWith('library3-c-')) return L.checkAction(a, button);
    switch (a) {
      case 'library3-open': return L.read(id);
      case 'library3-new': return L.form();
      case 'library3-edit': return L.form(id);
      case 'library3-pin': return toggle(id, false);
      case 'library3-archive': return toggle(id, true);
      case 'library3-rename': return rename(value, archived === '1');
      case 'library3-quick': return quick(id, item);
      case 'library3-task': return find('tasks', id) ? H.taskForm(id) : H.toast('所关联的事项已移除。');
      case 'library3-project': return H.proj(id) ? H.go('projects', id) : H.toast('所关联的项目已移除。');
      case 'library3-files-home': return H.modules.files.home();
    }
  }
  function event(ev) {
    const target = ev.target;
    if (target.form?.id === 'library3-edit-form') {
      L.checkEvent(ev);
      return L.editorEvent(ev);
    }
    if (target.form?.id === quickId || target.form?.id === renameId) return;
    if (target.closest('.library3-reader')) return L.readerEvent(ev);
    return L.browseEvent(ev);
  }
  function submit(form) {
    switch (form.id) {
      case renameId: return submitRename(form);
      case quickId: return submitQuick(form);
      case 'library3-edit-form': return L.submitEditor(form);
    }
  }
  function capture(form) {
    switch (form.id) {
      case renameId: return {kind: 'rename', category: form.dataset.category, archived: form.dataset.archived === '1'};
      case quickId: return {kind: 'quick', id: form.dataset.id, item: form.dataset.item};
      case 'library3-edit-form': return {kind: 'edit', editor: L.captureEditor(form)};
    }
  }
  function reopen(meta) {
    switch (meta.kind) {
      case 'rename': return rename(meta.category, meta.archived);
      case 'quick': return quick(meta.id, meta.item);
      case 'edit': return L.reopenEditor(meta.editor);
    }
  }
  function restored(form, meta) {
    if (meta.kind === 'edit') L.restoredEditor(form, meta.editor);
  }
  // A stale editor can be recovered read-only. Include unnamed controls in
  // the copyable plain-text summary, and use that draft's own snapshot only.
  function recoveryText(meta, data) {
    if (!meta) return '';
    if (meta.kind === 'rename') return '原分类　' + (meta.category || '未分类');
    if (meta.kind === 'quick') {
      const source = data.refs.find(r => r.id === meta.id);
      return ['来源资料　' + (source?.title || '无标题'), '清单项　' + (row(source, meta.item)?.text || '')].join('\n');
    }
    if (meta.kind !== 'edit') return '';
    const draft = meta.editor, lines = [];
    if (draft.project) lines.push('项目　' + (data.projects.find(p => p.id === draft.project)?.name || '原项目不可用'));
    if (draft.tasks.length) {
      const tasks = new Map(data.tasks.map(t => [t.id, t.title]));
      for (const id of draft.tasks) lines.push('关联事项　' + (tasks.get(id) || '已移除的事项'));
    }
    for (const item of draft.checklist) lines.push((item.done ? '☑ ' : '☐ ') + item.text);
    return lines.join('\n');
  }
  Object.assign(L, {action, event, submit, capture, reopen, restored, recoveryText, reset: () => L.resetBrowse()});
})();

// ---- Library checklist ----
(()=>{
  'use strict';
  const H=globalThis.Phi,L=H.modules.library3??={},C=globalThis.PhiLibrary3;
  const {e,I,button,iconBtn,key,idk,$,$$}=H;
  const countLabel=(done,total)=>total?`已完成 ${done} / ${total}`:'';
  const editor='.library3-check-editor';
  const rowSelector=editor+' ol > li';

  function checklist(r){
    const {done,total}=C.counts(r);
    if(!total)return '';
    const tasks=new Map(H.S.data.tasks.map(t=>[t.id,t]));
    const rows=C.items(r).map((row,i)=>{
      const attrs=idk(r.id)+key('item',row.id);
      const control=button('library3-c-toggle',
        `<span class="library3-check-box">${row.done?I('check',15):''}</span><span>${e(row.text)}</span>`,
        '','library3-check-toggle',attrs+` role="checkbox" aria-checked="${row.done}"`);
      const task=tasks.get(row.task);
      const link=task
        ?button('library3-task',I('rightup',15)+'查看事项',`查看事项「${task.title}」`,'library3-check-link',idk(task.id))
        :button('library3-quick',I('plus',15)+(row.task?'重新创建':'添加事项'),
          `${row.task?'原事项已不存在，重新创建':'添加事项'} · 第 ${i+1} 项`,'library3-check-link',attrs);
      return `<li>${control}${link}</li>`;
    }).join('');
    return `<section class="library3-check-read" aria-label="清单">
      <div class="library3-check-head"><h3>清单</h3><span>${countLabel(done,total)}</span></div>
      <progress aria-label="清单完成进度" max="${total}" value="${done}"></progress>
      <ul>${rows}</ul></section>`;
  }

  function editRow(row,i,total){
    const label=`第 ${i+1} 项`;
    return `<li>
      <label><input type="checkbox" aria-label="${label}已完成" data-p3="library3"${row.done?' checked':''}></label>
      <textarea rows="1" aria-label="${label}内容" placeholder="填写清单内容" data-p3="library3"></textarea>
      <div class="library3-check-actions">
        ${iconBtn('library3-c-up','up','上移'+label,i===0?' disabled':'')}
        ${iconBtn('library3-c-down','down','下移'+label,i===total-1?' disabled':'')}
        ${iconBtn('library3-c-remove','trash','删除'+label,'','library3-check-remove',16)}
      </div></li>`;
  }
  const editRows=rows=>rows.map((row,i)=>editRow(row,i,rows.length)).join('');
  function editChecklist(){
    return `<section class="library3-check-editor" aria-label="清单">
      <div class="library3-check-head"><h3>清单</h3><span aria-live="polite"></span></div>
      <ol></ol>
      ${button('library3-c-add',I('plus',16)+'添加一项','','text-button')}</section>`;
  }
  function captureChecklist(form){
    return $$(rowSelector,form).map(li=>({
      id:li.dataset.item,text:$('textarea',li).value,done:$('input',li).checked
    }));
  }
  function restoreChecklist(form,rows){
    if(!Array.isArray(rows))return;
    $(editor+' ol',form).innerHTML=editRows(rows);
    // Assign the original strings through DOM properties so parsing cannot
    // normalize unusual identifiers or replace embedded control characters.
    $$(rowSelector,form).forEach((li,i)=>{
      li.dataset.item=rows[i].id;
      $('textarea',li).value=rows[i].text;
    });
    updateCount(form);
  }
  function updateCount(form){
    $(editor+' [aria-live]',form).textContent=countLabel($$(rowSelector+' input:checked',form).length,$$(rowSelector,form).length);
  }

  function collectChecklist(form,r){
    const rows=captureChecklist(form),old=r?.checklist||{};
    const result=Object.fromEntries(rows.map(({id,text,done},i)=>{
      if(!text.trim()){
        $$(rowSelector,form)[i].querySelector('textarea').focus();
        throw Error(`请填写清单第 ${i+1} 项，或删除该项。`);
      }
      const prior=Object.hasOwn(old,id)?old[id]:null;
      // Textarea values normalize line endings even when the item was never edited.
      if(prior?.text.replace(/\r\n?/g,'\n')===text)text=prior.text;
      return [id,{...prior,text,done,order:prior?.order??i}];
    }));
    // Preserve original ranks (including ties after sync) when the visible order still matches.
    if(C.items({checklist:result}).some((row,i)=>row.id!==rows[i].id)){
      rows.forEach(({id},i)=>{result[id].order=i;});
    }
    return result;
  }

  function checkAction(a,b){
    if(a==='library3-c-toggle'){
      const {id,item}=b.dataset;
      const entries=H.find('refs',id)?.checklist;
      if(!entries||!Object.hasOwn(entries,item))return H.toast('清单内容已变化，请重新打开资料。');
      const done=!entries[item].done;
      const saved=H.change(done?'已勾选清单项':'已取消勾选',data=>{
        const ref=data.refs.find(r=>r.id===id);
        ref.checklist[item].done=done;
        ref.updated=C.updated();
      },{keepSheet:true});
      if(saved)L.refreshRead(id,item);
      return;
    }

    const form=b.form;
    if(form?.id!=='library3-edit-form')return;
    const rows=captureChecklist(form),item=b.closest('li')?.dataset.item;
    const i=rows.findIndex(row=>row.id===item);
    let next=i;
    if(a==='library3-c-add'){
      next=rows.length;
      rows.push({id:H.uid(),text:'',done:false});
    }else if(i<0)return;
    else if(a==='library3-c-remove'){
      rows.splice(i,1);
      next=Math.min(i,rows.length-1);
    }else if(a==='library3-c-up'||a==='library3-c-down'){
      next=i+(a==='library3-c-up'?-1:1);
      if(!rows[next])return;
      [rows[i],rows[next]]=[rows[next],rows[i]];
    }else return;
    form.dataset.changed='1';
    restoreChecklist(form,rows);
    const row=$$(rowSelector,form)[next];
    if(!row)return $(editor+' [data-act="library3-c-add"]',form).focus();
    const move=a==='library3-c-up'||a==='library3-c-down';
    const same=move&&$(`[data-act="${a}"]:enabled`,row);
    (same||$('textarea',row)).focus();
  }

  function checkEvent(ev){
    const el=ev.target;
    if(el.form?.id!=='library3-edit-form'||!el.closest(editor))return;
    el.form.dataset.changed='1';
    if(el.type==='checkbox')updateCount(el.form);
  }
  Object.assign(L,{checklist,editChecklist,collectChecklist,captureChecklist,restoreChecklist,checkAction,checkEvent});
})();


// ---- Library browse ----
(function(){
  'use strict';
  const H=globalThis.Phi, {S,I,e,button,iconBtn,idk,key,options}=H;
  const pageSize=48;
  const defaults=()=>({category:null,archived:false,tag:'',project:'',month:'',query:'',sort:'updated',pinned:false,unfinished:false});
  let filters=defaults(), limit=pageSize, expanded=false;

  function resetBrowse(){
    filters=defaults();
    limit=pageSize;
    expanded=false;
  }
  function filterCategory(category=null,archived=false,record){
    const {sort,month}=filters;
    resetBrowse();
    filters.sort=sort;
    // Keep the source month on rename or edit, but allow a new note to appear.
    if(month&&(!record||PhiLibrary3.months(record).includes(month)))filters.month=month;
    filters.category=category;
    filters.archived=!!archived;
    if(S.view==='library')H.render();
  }
  // An undo, incoming sync or restored snapshot can remove the selected
  // category. Derive the visible filter without modifying the saved data.
  function activeCategory(){
    const value=filters.category;
    return value!==null&&S.data.refs.some(r=>(r.category||'')===value)?value:null;
  }
  function currentCategory(){
    return activeCategory()??'';
  }
  function isFiltered(){
    return activeCategory()!==null||filters.query||filters.project||filters.tag||filters.month||filters.pinned||filters.unfinished;
  }
  function filterLabel(){
    const n=[activeCategory()!==null,filters.project,filters.tag,filters.month,filters.pinned,filters.unfinished].filter(Boolean).length;
    return n?'筛选 '+n:'筛选';
  }

  function sourceMonths(months,selected=filters.month){
    return months.length?`<span class="lb3-months">来源 ${months.map(m=>`<span${m===selected?' class="lb3-selected-month"':''}>${e(H.currentMonth(m))}</span>`).join(' ')}</span>`:'';
  }
  // Bound repeated labels in the grid; the reader and editor keep the full text.
  function preview(text,max){
    return text.length>max?text.slice(0,max).replace(/[\uD800-\uDBFF]$/,'')+'…':text;
  }
  function card(r,projects,taskIds){
    const {total,done}=PhiLibrary3.counts(r), title=preview(r.title||'无标题',160);
    const months=PhiLibrary3.months(r);
    const label=months.length?title+' · 来源 '+months.map(H.currentMonth).join('、'):title;
    const attrs=idk(r.id), tags=r.tags||[], project=projects.get(r.project);
    const tasks=new Set(r.tasks||[]);
    for(const item of Object.values(r.checklist||{}))if(item.task)tasks.add(item.task);
    const available=[...tasks].filter(id=>taskIds.has(id)).length;
    const summary=r.hidePreview?'':preview((r.body||'').trim(),220).replace(/\s+/g,' ');
    const progress=total?`<span class="lb3-progress"><progress value="${done}" max="${total}" aria-label="清单进度"></progress>清单 ${done}/${total}</span>`:'';
    const context=[
      r.project?`<span>${I('projects',14)}<span class="lb3-brief">${e(project||'项目已移除')}</span></span>`:'',
      available?`<span>${I('today',14)}${available} 条关联事项</span>`:'',
      tasks.size>available?`<span>${tasks.size-available} 条事项已移除</span>`:''
    ].join('');
    return `<article class="lb3-card">
      <div class="lb3-top"><span>${I('folder',15)}<span class="lb3-brief">${e(r.category||'未分类')}</span></span>
        ${iconBtn('library3-pin','pin',(r.starred?'取消置顶':'置顶')+'「'+label+'」',attrs+` aria-pressed="${!!r.starred}"`)}
        ${iconBtn('library3-edit','edit','编辑「'+label+'」',attrs)}
      </div>
      ${button('library3-open',`<strong>${e(title)}</strong>
        ${sourceMonths(months)}
        ${summary?`<span class="lb3-excerpt">${e(summary)}</span>`:''}
        ${context?`<span class="lb3-context">${context}</span>`:''}
        ${tags.length?`<span class="lb3-tags">${tags.slice(0,3).map(tag=>`<span>#${e(tag)}</span>`).join('')}${tags.length>3?`<span>+${tags.length-3}</span>`:''}</span>`:''}
        <span class="lb3-foot">${progress}${r.updated?`<time datetime="${e(r.updated.slice(0,10))}">更新于 ${e(r.updated.slice(0,10))}</time>`:''}</span>`,label,'lb3-open',attrs)}
    </article>`;
  }

  function results(){
    const rows=PhiLibrary3.list(S.data,{...filters,category:activeCategory()});
    const projects=new Map(S.data.projects.map(p=>[p.id,p.name||'未命名项目']));
    let body;
    if(rows.length){
      const taskIds=new Set(S.data.tasks.map(t=>t.id));
      body=`<div class="lb3-grid">${rows.slice(0,limit).map(r=>card(r,projects,taskIds)).join('')}</div>`;
      if(rows.length>limit)body+=button('library3-b-more',`显示更多（还剩 ${rows.length-limit} 份）`+I('down',15),'','more-rows');
    }else if(isFiltered())body=H.empty('search','没有符合条件的资料','试试其他关键词，或清除筛选条件。');
    else if(filters.archived)body=H.empty('folder','暂无已归档资料','归档后的资料会保留在这里。');
    else body=H.empty('library','暂无资料','新建资料，保存长期笔记、参考内容或常用清单。');
    return `<div class="lb3-summary"><span role="status">共 ${rows.length} 份资料</span>
      ${isFiltered()?button('library3-b-clear',I('close',15)+'清除筛选','','text-button'):''}</div>${body}`;
  }

  const field=name=>` data-p3="library3" data-lb3-filter="${name}"`;
  const select=(name,label,choices)=>`<select aria-label="${label}"${field(name)}>${options(choices,filters[name])}</select>`;
  const sourceEntry=()=>H.modules.origin4?.entry(filters.month||undefined)||'';
  function rename(){
    if(filters.category===null||!S.data.refs.some(r=>(r.category||'')===filters.category))return '';
    return iconBtn('library3-rename','edit','重命名分类「'+(currentCategory()||'未分类')+'」',
      key('value',currentCategory())+(filters.archived?' data-archived="1"':''));
  }
  const toggle=(name,label,icon)=>button('library3-b-'+name,I(icon,16)+label,'','lb3-toggle',` aria-pressed="${filters[name]}"`);
  function view(){
    const {refs,projects}=S.data;
    const categories=new Set(), tags=new Map(), months=new Set();
    let archived=0;
    for(const r of refs){
      categories.add(r.category||'');
      for(const month of PhiLibrary3.months(r))months.add(month);
      if(r.archived)archived++;
      for(const tag of r.tags||[])tags.set(tag.trim().normalize('NFKC').toLowerCase(),tag);
    }
    const category=activeCategory();
    if(filters.month&&!months.has(filters.month))filters.month='';
    if(filters.tag)tags.set(filters.tag.trim().normalize('NFKC').toLowerCase(),filters.tag);
    const projectChoices=projects.map(p=>[p.id,p.name||'未命名项目']);
    if(filters.project&&!projects.some(p=>p.id===filters.project))projectChoices.push([filters.project,'项目已移除']);
    const collator=new Intl.Collator('zh-CN',{numeric:true});
    const sorted=values=>[...values].sort(collator.compare);
    const cats=sorted(categories).map(c=>[c,c||'未分类']);
    const monthChoices=[...months].sort().reverse().map(m=>[m,H.currentMonth(m)]);
    const entry=sourceEntry();
    const actions=(entry?`<span class="lb3-source-entry">${entry}</span>`:'')+
      button('library3-files-home',I('folder',17)+'附件','','secondary')+button('library3-new',I('plus',17)+'新建资料','','primary');
    return `<section class="wide-page lb3-browser${expanded?' lb3-expanded':''}">
      ${H.head('资料库','',`<div class="hstack">${actions}</div>`)}
      <div class="lb3-tools">
        ${H.tab('library3-b-scope',[['active','未归档 '+(refs.length-archived)],['archived','已归档 '+archived]],filters.archived?'archived':'active')}
        <label class="lb3-search">${I('search',17)}<input type="search" aria-label="搜索资料" autocomplete="off" placeholder="搜索标题、正文、标签或清单" value="${e(filters.query)}"${field('query')}></label>
        ${button('library3-b-filters',I('filter',16)+'<span>'+filterLabel()+'</span>','','lb3-disclosure secondary',` aria-controls="lb3-toggles lb3-selects" aria-expanded="${expanded}"`)}
        <div class="lb3-toggles" id="lb3-toggles">${toggle('pinned','仅置顶','pin')}${toggle('unfinished','清单未完成','list')}</div>
      </div>
      <div class="lb3-selects${months.size?' lb3-with-month':''}" id="lb3-selects">
        <div class="lb3-category"><select aria-label="分类"${field('category')}><option value=""${category===null?' selected':''}>全部分类</option>${options(cats,category)}</select><span class="lb3-rename">${rename()}</span></div>
        ${select('tag','标签',[['','全部标签'],...sorted(tags.values()).map(t=>[t,t])])}
        ${select('project','项目',[['','全部项目'],...projectChoices])}
        ${months.size?select('month','来源月份',[['','全部来源月份'],...monthChoices]):''}
        ${select('sort','排序',[['updated','最近更新'],['title','按标题排序']])}
      </div>
      <div class="lb3-results">${results()}</div>
    </section>`;
  }

  // Update the matches alone while typing. Replacing the search box would interrupt IME input.
  function refresh(root){
    root.querySelector('.lb3-disclosure span').textContent=filterLabel();
    root.querySelector('.lb3-results').innerHTML=results();
  }
  function browseEvent(ev){
    const el=ev.target;
    if(!el.matches('[data-lb3-filter]'))return false;
    const root=el.closest('.lb3-browser');
    if(!root)return false;
    const name=el.dataset.lb3Filter;
    const value=name==='category'&&el.selectedIndex===0?null:el.value;
    if(filters[name]===value)return true;
    filters[name]=value;
    limit=pageSize;
    if(name==='category')root.querySelector('.lb3-rename').innerHTML=rename();
    if(name==='month'){
      const entry=root.querySelector('.lb3-source-entry');
      if(entry)entry.innerHTML=sourceEntry();
    }
    refresh(root);
    return true;
  }
  function browseAction(a,b){
    const root=b.closest('.lb3-browser');
    if(!root)return false;
    if(a==='library3-b-filters'){
      expanded=!expanded;
      root.classList.toggle('lb3-expanded',expanded);
      b.setAttribute('aria-expanded',String(expanded));
      return true;
    }
    if(a==='library3-b-more'){
      const index=limit;
      limit+=pageSize;
      refresh(root);
      root.querySelectorAll('.lb3-open')[index]?.focus({preventScroll:true});
      return true;
    }
    if(a==='library3-b-clear'){
      const {archived,sort}=filters;
      resetBrowse();
      Object.assign(filters,{archived,sort});
      H.render();
      H.$('.lb3-search input')?.focus({preventScroll:true});
      return true;
    }
    if(a==='library3-b-scope'){
      filters.archived=b.dataset.value==='archived';
      root.querySelector('.lb3-rename').innerHTML=rename();
      for(const el of root.querySelectorAll('[data-act="library3-b-scope"]')){
        el.classList.toggle('active',el===b);
        el.setAttribute('aria-pressed',String(el===b));
      }
    }else if(a==='library3-b-pinned'||a==='library3-b-unfinished'){
      const name=a.slice('library3-b-'.length);
      filters[name]=!filters[name];
      b.setAttribute('aria-pressed',String(filters[name]));
    }else return false;
    limit=pageSize;
    refresh(root);
    return true;
  }

  function onNav(view){
    if(view!=='library')resetBrowse();
  }
  Object.assign(H.modules.library3??={}, {view,browseAction,browseEvent,resetBrowse,filterCategory,currentCategory,sourceMonths,currentMonth:()=>filters.month,onNav});
})();

// ---- Library reader ----
(() => {
  'use strict';
  const H = globalThis.Phi, L = H.modules.library3 ??= {};
  const {e, I, $, $$, button, iconBtn, idk, key} = H;

  function links(r) {
    const rows = [];
    if (r.project) {
      const p = H.proj(r.project);
      rows.push(p ? button('library3-project', I('folder',16) + '<span>' + e(p.name || '未命名项目') + '</span>' + I('rightup',14),
        '打开项目「' + (p.name || '未命名项目') + '」', '', idk(p.id)) : '<small>找不到关联项目</small>');
    }
    if (r.tasks?.length) {
      const tasks = new Map(H.S.data.tasks.map(t => [t.id,t]));
      for (const id of r.tasks) {
        const t = tasks.get(id);
        rows.push(t ? button('library3-task', I(t.done ? 'done' : 'today',16) + '<span>' + e(t.title) + '</span>' + I('rightup',14),
          '查看事项「' + t.title + '」', '', idk(id)) : '<small>找不到关联事项</small>');
      }
    }
    return rows.length ? '<div class="l3r-links" role="group" aria-label="关联项目和事项">' + rows.join('') + '</div>' : '';
  }

  function context(r) {
    const months = PhiLibrary3.months(r);
    const source = months.length === 1 ? '来源 ' + H.currentMonth(months[0]) : '';
    return [source, r.category || '未分类', r.archived && '已归档', r.updated && '更新于 ' + r.updated.slice(0,10)].filter(Boolean).join(' · ');
  }

  function sourceLinks(r, month) {
    const months = PhiLibrary3.months(r);
    if (!months.length) return '';
    const viewer = H.modules.origin4;
    const locations = PhiLibrary3.origins(r);
    const monthly = months.length > 1 && viewer ? months.map(m => {
      const origins = locations.filter(place => place.month === m);
      const link = viewer.link({origins}, H.currentMonth(m));
      return `<span${m === month ? ' class="lb3-selected-month"' : ''}>${link}</span>`;
    }).join('') : '';
    const all = viewer?.link(PhiLibrary3.preferSource(r, month), monthly ? '全部原文' : '查看原文') || '';
    return `<div class="l3r-origins" role="group" aria-label="资料来源">
      ${monthly ? `<div class="l3r-month-links">${monthly}</div>` : L.sourceMonths(months, month)}${all}
    </div>`;
  }
  function footer(r) {
    return iconBtn('delete-ref','trash','删除资料',idk(r.id),'destructive') +
      button('library3-pin', I('pin',16) + (r.starred ? '取消置顶' : '置顶'), '', 'secondary', idk(r.id)) +
      button('library3-archive', r.archived ? '取消归档' : '归档', '', 'secondary', idk(r.id)) +
      button('library3-edit', I('edit',16) + '编辑', '编辑资料', 'primary', idk(r.id));
  }

  function article(body) {
    const parts = globalThis.PhiLibrary3.sections(body);
    const toc = [], content = [];
    for (const [i, part] of parts.entries()) {
      if (part.level) {
        const level = part.level, title = e(part.title), tag = 'h' + Math.min(6, level + 2);
        toc.push(button('library3-r-jump', title, '', 'l3r-level-' + level, key('pos',i)));
        content.push(`<${tag} tabindex="-1" class="l3r-level-${level}" id="l3r-section-${i}" data-l3r-text>${title}</${tag}>`);
      }
      if (part.text) content.push('<p data-l3r-text>' + e(part.text) + '</p>');
    }
    const menu = toc.length ? button('library3-r-toc', I('list',17) + '目录', '', 'l3r-menu',
      ' aria-expanded="false" aria-controls="l3r-toc"') : '';
    const nav = toc.length ? `<nav aria-label="文内目录" id="l3r-toc" hidden>
      ${button('library3-r-jump', I('up',14) + '资料开头', '', '', key('pos','top'))}${toc.join('')}</nav>` : '';
    return {
      tools: `<div class="l3r-tools"><div class="l3r-bar">${menu}
        <label>${I('search',16)}<input id="l3r-search" type="search" data-p3="library3" placeholder="查找正文" aria-label="查找正文及章节标题" autocomplete="off" maxlength="256" spellcheck="false" enterkeyhint="search"></label>
        <output class="l3r-status" aria-live="polite" aria-atomic="true"></output>
        <div class="l3r-steps" hidden>${iconBtn('library3-r-prev','up','上一处匹配')}${iconBtn('library3-r-next','down','下一处匹配')}</div>
      </div>${nav}</div>`,
      html: '<article class="l3r-body" aria-label="资料正文">' + content.join('') + '</article>'
    };
  }

  function read(id, month = L.currentMonth()) {
    const r = H.find('refs',id);
    if (!r) return H.toast('找不到这份资料。');
    const a = r.body?.trim() ? article(r.body) : null;
    const sources = sourceLinks(r, month);
    const top = a && (r.body.length > 1600 || /^(?:[^\n]*\n){24}/.test(r.body))
      ? button('library3-r-jump', I('up',14) + '返回资料开头', '', 'text-button l3r-back-top', key('pos','top')) : '';
    const tags = r.tags?.length ? '<div class="l3r-tags">' + r.tags.map(t => '<span>' + e(t) + '</span>').join('') + '</div>' : '';
    H.sheet('ref-read', r.title || '无标题', `<div class="l3r-root"${idk(id)}>
      ${a?.tools || ''}${sources}${tags}${links(r)}
      <div class="l3r-files">${H.modules.files?.buttons('refs',id) || ''}</div>
      <div class="l3r-checks">${L.checklist(r)}</div>
      ${a?.html || '<p class="l3r-empty">尚无正文</p>'}${top}
    </div>`, {cls:'library3-reader',context:context(r),footer:footer(r)});
    const input = $('#l3r-search');
    if (input) watchReadingWidth(input.closest('.l3r-root'));
    input?.addEventListener('compositionend', readerEvent);
    input?.addEventListener('keydown', ev => {
      if (ev.key !== 'Enter' || ev.isComposing || ev.keyCode === 229) return;
      ev.preventDefault();
      move(ev.target.closest('.l3r-root'), ev.shiftKey ? -1 : 1);
    });
  }

  // Keep the actual search input, text selection and marked passages mounted.
  function refreshRead(id, focusItem = '') {
    const root = $('.library3-reader .l3r-root');
    if (!root || root.dataset.id !== id) return;
    const r = H.find('refs',id);
    if (!r) return H.hide();
    const sheet = root.closest('.sheet'), scroller = root.closest('.sheet-body');
    const scroll = scroller.scrollTop, active = document.activeElement;
    const foot = $('.sheet-footer',sheet);
    const action = foot.contains(active) && active.dataset.act;
    $('.sheet-header span',sheet).textContent = context(r);
    $('.l3r-checks',root).innerHTML = L.checklist(r);
    foot.innerHTML = footer(r);
    const focus = focusItem ? $$('.l3r-checks [data-act="library3-c-toggle"]',root).find(b => b.dataset.item === focusItem)
      : action && $$('button',foot).find(b => b.dataset.act === action);
    if (focus) focus.focus({preventScroll:true});
    scroller.scrollTop = scroll;
  }

  function menu(root, open) {
    const nav = $('#l3r-toc',root);
    if (!nav) return;
    nav.hidden = !open;
    $('.l3r-menu',root).setAttribute('aria-expanded',String(open));
  }

  function reveal(root, el) {
    const scroller = root.closest('.sheet-body');
    scroller.scrollTop += el.getBoundingClientRect().top - $('.l3r-tools',root).getBoundingClientRect().bottom - 14;
  }

  // Remember whether the user was looking at the selected hit before wrapping
  // changed. A height-only keyboard resize must not reposition the document.
  const visibleHit = new WeakSet();
  function watchReadingWidth(root) {
    if (typeof ResizeObserver !== 'function') return;
    const body = $('.l3r-body',root), scroller = root.closest('.sheet-body');
    const tools = $('.l3r-tools',root), overlay = root.closest('#overlay');
    let width = body.getBoundingClientRect().width;
    function track() {
      const mark = $('.l3r-current',body);
      // Scroll anchoring may fire before ResizeObserver reports the new width.
      if (!mark || body.getBoundingClientRect().width !== width) return;
      const rect = mark.getBoundingClientRect();
      if (rect.bottom > tools.getBoundingClientRect().bottom && rect.top < scroller.getBoundingClientRect().bottom)
        visibleHit.add(root);
      else visibleHit.delete(root);
    }
    const resize = new ResizeObserver(() => {
      const next = body.getBoundingClientRect().width;
      if (!next || next === width) return;
      width = next;
      const mark = $('.l3r-current',body);
      if (mark && visibleHit.has(root) && !$('#l3r-toc:not([hidden])',root)) reveal(root,mark);
    });
    // The shared sheet host replaces its children on Back, Close and lock.
    const lifetime = new MutationObserver(() => {
      if (root.isConnected) return;
      resize.disconnect();
      lifetime.disconnect();
      scroller.removeEventListener('scroll',track);
    });
    scroller.addEventListener('scroll',track,{passive:true});
    resize.observe(body);
    lifetime.observe(overlay,{childList:true});
  }

  // Bound DOM growth for very frequent matches. Count every hit and rebuild the
  // highlighted window only when navigation crosses its boundary.
  const windowSize = 500;
  function search(root, index = 0) {
    const q = $('#l3r-search',root).value.trim();
    const pattern = q && new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu');
    const start = Math.floor(index / windowSize) * windowSize;
    let total = 0;
    for (const el of $$('[data-l3r-text]',root)) {
      const raw = el.textContent;
      let pos = 0, html = '';
      if (pattern) for (const match of raw.matchAll(pattern)) {
        const i = total++;
        if (i < start || i >= start + windowSize) continue;
        html += e(raw.slice(pos,match.index)) + '<mark data-hit="' + i + '">' + e(match[0]) + '</mark>';
        pos = match.index + match[0].length;
      }
      if (pos) el.innerHTML = html + e(raw.slice(pos));
      else if (el.childElementCount) el.textContent = raw;
    }
    menu(root,false);
    root.dataset.total = String(total);
    $('.l3r-steps',root).hidden = total < 2;
    if (total) show(root,index);
    else $('.l3r-status',root).textContent = q ? '未找到' : '';
  }

  function show(root, index) {
    const mark = $('mark[data-hit="' + index + '"]',root);
    if (!mark) return;
    $('.l3r-current',root)?.classList.remove('l3r-current');
    mark.classList.add('l3r-current');
    root.dataset.cursor = String(index);
    $('.l3r-status',root).textContent = (index + 1) + ' / ' + root.dataset.total;
    reveal(root,mark);
    visibleHit.add(root);
  }
  function move(root, step) {
    const n = Number(root.dataset.total);
    if (!n) return;
    menu(root,false);
    const current = Number(root.dataset.cursor), index = (current + step + n) % n;
    if (Math.floor(index / windowSize) === Math.floor(current / windowSize)) show(root,index);
    else search(root,index);
  }
  function readerAction(a,b) {
    const root = b.closest('.l3r-root');
    if (!root) return;
    switch (a) {
      case 'library3-r-prev': return move(root,-1);
      case 'library3-r-next': return move(root,1);
      case 'library3-r-toc': return menu(root,$('#l3r-toc',root).hidden);
      case 'library3-r-jump': {
        menu(root,false);
        if (b.dataset.pos === 'top') {
          root.closest('.sheet-body').scrollTop = 0;
          ($('.l3r-menu',root) || root.closest('.sheet')).focus({preventScroll:true});
          return;
        }
        const heading = document.getElementById('l3r-section-' + b.dataset.pos);
        if (heading) {
          heading.focus({preventScroll:true});
          reveal(root,heading);
        }
        break;
      }
    }
  }
  function readerEvent(ev) {
    const el = ev.target;
    if (el.id !== 'l3r-search' || ev.isComposing) return;
    const root = el.closest('.l3r-root');
    if (!root || el.dataset.last === el.value) return;
    el.dataset.last = el.value;
    search(root);
  }

  Object.assign(L,{read,refreshRead,readerAction,readerEvent});
})();

// ---- Library editor ----
(function library3Editor(){
  'use strict';
  const H=globalThis.Phi,L=H.modules.library3??={};
  const {S,$,e,I,button}=H;
  const pickedLimit=5,resultLimit=8;
  const formId='library3-edit-form';
  // The search index and selection belong to this form, never to the saved snapshot.
  const pickers=new WeakMap();
  const fold=value=>value.normalize('NFKC').toLowerCase();
  const tagText=r=>(r.tags||[]).join('，');
  const plain=(original,value)=>original?.replace(/\r\n?/g,'\n')===value?original:value;

  function linkFields(){
    return `<details class="library3-picker">
      <summary>直接关联事项 <span data-library3-count aria-live="polite"></span></summary>
      <div data-library3-selected></div>
      <label class="field"><span>查找已有事项</span>
        <input type="search" data-library3-search placeholder="标题、日期或项目名" enterkeyhint="search" aria-controls="library3-options">
      </label>
      <div class="library3-match" role="status"></div>
      <div id="library3-options"></div>
    </details>`;
  }

  function pageRows(rows,state,key,limit){
    const pages=Math.ceil(rows.length/limit);
    const page=state[key]=Math.max(0,Math.min(state[key],pages-1));
    const prefix=key==='page'?'library3-e-':'library3-e-picked-';
    const pager=pages<2?'':`<div class="library3-pager">
      ${button(prefix+'prev','上一页','','text-button',page?'':' disabled')}
      <span>${page+1} / ${pages}</span>
      ${button(prefix+'next','下一页','','text-button',page+1<pages?'':' disabled')}</div>`;
    return rows.slice(page*limit,(page+1)*limit).map((row,i)=>{
      const {id,title,info}=row;
      const selected=key==='pickedPage';
      const label=(selected?'解除关联':'关联')+' · '+title+' · '+info;
      return button(selected?'library3-e-remove':'library3-e-add',
        `<span>${e(title)}<small>${e(info)}</small></span>${I(selected?'close':'plus',17)}`,
        label,'library3-choice',H.idk(id)+H.key('index',page*limit+i));
    }).join('')+pager;
  }

  function refresh(el){
    const state=pickers.get(el),picker=$('.library3-picker',el);
    $('[data-library3-count]',el).textContent=state.links.length?'已关联 '+state.links.length+' 条':'未关联';
    state.stale=!picker.open;
    if(state.stale)return;
    if(!state.index){
      const projects=new Map(S.data.projects.map(p=>[p.id,p.name]));
      state.index=new Map(S.data.tasks.map(t=>{
        const info=[t.date,t.start,projects.get(t.project),t.done?'已完成':''].filter(Boolean).join(' · ');
        return [t.id,{id:t.id,title:t.title,info,project:t.project,date:t.date,key:fold(t.title+'\n'+info)}];
      }));
      state.rows=Array.from(state.index.values()).sort((a,b)=>b.date.localeCompare(a.date));
    }
    state.query=$('[data-library3-search]',el).value;
    const terms=fold(state.query).split(/\s+/).filter(Boolean);
    const selected=new Set(state.links),project=el.elements.project.value;
    const same=[],other=[];
    for(const row of state.rows){
      if(selected.has(row.id)||!terms.every(term=>row.key.includes(term)))continue;
      (project&&row.project===project?same:other).push(row);
    }
    state.results=same.concat(other);
    const picked=state.links.map((id,i)=>state.index.get(id)||{
      id,title:`第 ${i+1} 条关联事项已找不到`,info:'保留关联，点此可移除'
    });
    $('[data-library3-selected]',el).innerHTML=pageRows(picked,state,'pickedPage',pickedLimit);
    $('#library3-options',el).innerHTML=pageRows(state.results,state,'page',resultLimit);
    const n=state.results.length;
    $('.library3-match',el).textContent=n?`${n} 条可选${project?' · 同项目优先':''}`:
      terms.length?'没有可添加的匹配事项':selected.size?'没有其他可关联的事项':'暂无事项';
  }

  function form(id='',{project=''}={}){
    const r=id?H.find('refs',id):{};
    if(!r)return H.toast('找不到这份资料，请刷新列表。');
    const category=id?(r.category||''):(S.view==='library'&&L.currentCategory()||'随手记');
    const cats=new Set(S.data.refs.map(row=>row.category).filter(c=>c&&c!=='全部'));
    H.sheet('library3-edit',id?'编辑资料':'新建资料',`
      ${H.area('标题','title','','required placeholder="资料标题"',1)}
      <div class="pair">
        ${H.input('分类','category','','text','list="library3-categories" '+(id&&!r.category?'placeholder="未分类"':'required'))}
        ${H.select('所属项目','project',[['','不关联项目']],'')}
      </div>
      <datalist id="library3-categories">${[...cats].map(c=>`<option value="${e(c)}"></option>`).join('')}</datalist>
      ${H.area('正文','body','','placeholder="输入纯文本。行首用 # 加空格标记标题，便于按章节阅读。"',9)}
      ${H.area('标签（用逗号或换行分隔）','tags','','placeholder="可选"',1)}
      ${H.check('置顶这份资料','starred',r.starred)}
      ${H.check('在资料库和搜索结果中隐藏正文预览','hidePreview',r.hidePreview)}
      ${L.editChecklist()}
      ${linkFields()}`,{form:formId,cls:'library3-edit',data:'data-p3="library3"',focus:'[name=title]'});
    const el=$('#'+formId),fields=el.elements;
    el.dataset.id=id;
    // Set plain text directly. HTML parsing could discard a leading newline or replace characters.
    fields.title.value=r.title||'';
    fields.body.value=r.body||'';
    fields.tags.value=tagText(r);
    fields.category.value=category;
    L.restoreChecklist(el,PhiLibrary3.items(r));
    const chosen=id?r.project||'':project;
    for(const p of S.data.projects)fields.project.add(new Option(p.name||'未命名项目',p.id));
    if(chosen&&!H.proj(chosen))fields.project.add(new Option('原项目不可用（保留关联）',chosen));
    fields.project.value=chosen;
    pickers.set(el,{links:[...(r.tasks||[])],page:0,pickedPage:0});
    // The native toggle event can arrive after the first search or Enter key.
    // Replacing already-current options here would discard their keyboard focus.
    $('.library3-picker',el).addEventListener('toggle',ev=>{
      if(el.isConnected&&ev.target.open&&pickers.get(el).stale)refresh(el);
    });
    $('[data-library3-search]',el).addEventListener('keydown',ev=>{
      if(ev.key!=='Enter'||ev.isComposing||ev.keyCode===229||ev.metaKey||ev.ctrlKey)return;
      ev.preventDefault();
      $('#library3-options button',el)?.focus();
    });
    refresh(el);
  }

  function editorEvent(ev){
    const target=ev.target,el=target.form;
    if(!pickers.has(el))return;
    if(target.matches('[data-library3-search]')||target.name==='project'){
      if(target.matches('[data-library3-search]')&&target.value===pickers.get(el).query)return;
      pickers.get(el).page=0;
      refresh(el);
    }
  }

  function editorAction(a,b){
    const el=b.form,state=pickers.get(el);
    if(!state)return;
    const i=Number(b.dataset.index);
    let area='#library3-options',pos=0;
    switch(a){
      case 'library3-e-add':{
        const row=state.results[i];
        if(!row||state.links.includes(row.id))return;
        state.links.push(row.id);
        state.pickedPage=Math.floor((state.links.length-1)/pickedLimit);
        pos=i%resultLimit;
        el.dataset.changed='1';
        break;
      }
      case 'library3-e-remove':
        state.links.splice(i,1);
        el.dataset.changed='1';
        area='[data-library3-selected]';pos=i%pickedLimit;
        break;
      case 'library3-e-prev':state.page--;break;
      case 'library3-e-next':state.page++;break;
      case 'library3-e-picked-prev':state.pickedPage--;area='[data-library3-selected]';break;
      case 'library3-e-picked-next':state.pickedPage++;area='[data-library3-selected]';break;
      default:return;
    }
    refresh(el);
    const rows=H.$$(area+' .library3-choice',el);
    (rows[pos]||rows.at(-1)||$('[data-library3-search]',el)).focus();
  }

  function captureEditor(el){
    const state=pickers.get(el),body=el.elements.body;
    const focus=document.activeElement;
    const index=H.$$('input,select,textarea',el).indexOf(focus);
    return {id:el.dataset.id,project:el.elements.project.value,tasks:[...state.links],
      query:$('[data-library3-search]',el).value,open:$('.library3-picker',el).open,
      page:state.page,pickedPage:state.pickedPage,checklist:L.captureChecklist(el),
      focus:index<0?null:{index,start:focus.selectionStart??null,end:focus.selectionEnd??null,scroll:focus.scrollTop},
      start:body.selectionStart,end:body.selectionEnd,scroll:body.scrollTop};
  }
  function reopenEditor(meta){
    form(meta.id,{project:meta.project});
  }
  function restoredEditor(el,meta){
    const state=pickers.get(el);
    if(meta.project&&!H.proj(meta.project)&&meta.project!==el.elements.project.value)
      el.elements.project.add(new Option('原项目不可用（保留关联）',meta.project));
    el.elements.project.value=meta.project;
    state.links=[...meta.tasks];
    state.page=meta.page;
    state.pickedPage=meta.pickedPage;
    $('[data-library3-search]',el).value=meta.query;
    $('.library3-picker',el).open=meta.open;
    L.restoreChecklist(el,meta.checklist);
    refresh(el);
    el.elements.body.setSelectionRange(meta.start,meta.end);
    el.elements.body.scrollTop=meta.scroll;
    if(meta.focus){
      const field=H.$$('input,select,textarea',el)[meta.focus.index];
      if(field){
        field.focus({preventScroll:true});
        if(meta.focus.start!==null)field.setSelectionRange(meta.focus.start,meta.focus.end);
        field.scrollTop=meta.focus.scroll;
      }
    }
  }

  function submitEditor(el){
    const id=el.dataset.id,r=id?H.find('refs',id):{};
    if(!r)return H.formError('原资料已不存在。请先保留需要的文字，再返回资料库。');
    const f=el.elements,title=plain(r.title,f.title.value);
    if(!title.trim())return H.formError('请填写资料标题。');
    const category=f.category.value===r.category?.replace(/[\r\n]/g,'')?r.category:f.category.value.trim();
    const unclassified=id&&!r.category&&!category;
    if(!unclassified&&(!category.trim()||category.trim()==='全部'))return H.formError('请填写具体分类，不能用「全部」作为分类。');
    let checklist;
    try{checklist=L.collectChecklist(el,r);}catch(err){return H.formError(err.message);}
    const props={title,body:plain(r.body,f.body.value),starred:f.starred.checked,updated:PhiLibrary3.updated()};
    if(f.hidePreview && (f.hidePreview.checked || Object.hasOwn(r,'hidePreview')))props.hidePreview=f.hidePreview.checked;
    if(!unclassified)props.category=category;
    const tags=f.tags.value===tagText(r).replace(/\r\n?/g,'\n')?(r.tags||[]):PhiLibrary3.tags(f.tags.value);
    const tasks=pickers.get(el).links;
    if(tags.length||r.tags)props.tags=[...tags];
    if(tasks.length||r.tasks)props.tasks=[...tasks];
    if(f.project.value||r.project!==undefined)props.project=f.project.value;
    if(Object.keys(checklist).length||r.checklist)props.checklist=checklist;
    const saved=H.change('已保存资料',data=>{
      if(id)Object.assign(data.refs.find(row=>row.id===id),props);
      else data.refs.push({...props,id:H.uidLabel('refs')});
    });
    if(saved&&S.view==='library')L.filterCategory(category,!!r.archived,r);
    return saved;
  }
  Object.assign(L,{form,submitEditor,captureEditor,reopenEditor,restoredEditor,editorAction,editorEvent});
})();
