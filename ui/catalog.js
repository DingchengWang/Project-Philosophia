(() => {
  'use strict';
  const H = globalThis.Phi, C = globalThis.PhiCatalog;
  const {S, I, e, $, button, iconBtn, idk, area, input, select, check} = H;
  // Independent devices may create the same name under two different IDs.
  // Keep the saved names intact and distinguish only the selection labels.
  function choices(kind) {
    const rows = C.entries(S.data, kind);
    const groups = new Map();
    for (const [id, row] of rows) {
      if (!groups.has(row.name)) groups.set(row.name, []);
      groups.get(row.name).push(id);
    }
    const suffix = new Map();
    for (const ids of groups.values()) {
      if (ids.length > 1) ids.sort().forEach((id, i) => suffix.set(id, '（同名 ' + (i + 1) + '）'));
    }
    return rows.map(([id, row]) => suffix.has(id) ? [id, {...row, name:row.name + suffix.get(id)}] : [id, row]);
  }
  const categories = () => choices('categories');
  const templates = () => choices('templates');
  const category = id => C.category(S.data, id);
  const template = id => C.template(S.data, id);
  const project = id => S.data.projects.find(p => p.id === id);
  const projectName = row => row.name?.trim() ? row.name : '未命名项目';
  const value = (form, key) => form.elements.namedItem(key)?.value || '';
  const presets = source => C.presets(source, S.data);
  const sourceTask = form => form.dataset.id && S.data.tasks.find(t => t.id === form.dataset.id);
  const imported = t => !!(t?.origin || t?.origins);
  const importedHint = '导入事项的名称、备注和历史记录不会自动存入模板。已暂停或归档的原项目也会略过。';
  const nameAttrs = 'maxlength="80" autocomplete="off"';
  const colorOptions = () => Object.keys(H.colorNames).map(k => [k, H.legendName(k)]);
  const modeOptions = () => ['ai', 'mix', 'manual'].map(k => [k, H.modes[k].join(' ')]);
  const categoryOptions = (id, empty = '不分类') => {
    const opts = [['', empty], ...categories().map(([k, row]) => [k, row.name])];
    if (id && !category(id)) opts.push([id, '已移除的分类']);
    return opts;
  };

  function badge(task) {
    const row = task.category && category(task.category);
    return row ? `<span class="catalog-badge">${e(row.name)}</span>` : '';
  }

  function priorityDot(color) {
    if (!color || color === 'none') return '';
    return `<i aria-hidden="true" class="dot c-${e(color)}"></i>`;
  }
  function shortcut(id, row, act) {
    return button(act, I('star', 15) + priorityDot(row.color) + `<span>${e(row.name)}</span>`,
      '套用模板「' + row.name + '」 ' + describe(row), 'catalog-chip is-favorite', idk(id));
  }
  function home() {
    const common = templates().filter(([, row]) => row.favorite);
    const open = button('catalog-open', I('projects', 16) + '分类与模板', '', 'catalog-chip');
    return open + (common.length ? '<div class="catalog-home" aria-label="常用模板" role="group">' +
      common.map(([id, row]) => shortcut(id, row, 'catalog-pick')).join('') + '</div>' : '');
  }

  function describe(source) {
    const x = presets(source), parts = [];
    if (x.category) parts.push('分类 ' + category(x.category).name);
    if (x.project) parts.push('项目 ' + projectName(project(x.project)));
    if (x.start) parts.push(x.start + (x.end ? '–' + (x.end < x.start ? '次日 ' : '') + x.end : ' 开始'));
    if (x.color) parts.push(H.legendName(x.color));
    if (x.urgency !== undefined) parts.push(x.urgency ? '!'.repeat(x.urgency) : '无紧急标记');
    if (x.mode) parts.push(H.modes[x.mode].join(' '));
    if (x.title) parts.push('含名称');
    if (x.note) parts.push('含备注');
    return parts.join(' · ');
  }

  // Choosing a category or project never changes another field. Each set of
  // defaults is previewed and applied only on an explicit button press.
  function defaultsPreview(t) {
    return [
      ['category', '分类', category(t.category)?.defaults],
      ['project', '项目', project(t.project)?.defaults]
    ].map(([kind, label, defaults]) => {
      const preview = defaults && describe(defaults);
      return preview ? `<div class="catalog-apply"><span class="catalog-hint">${e(preview)}</span>
        ${button('catalog-use-' + kind, '套用' + label + '默认值', '', 'subtle')}</div>` : '';
    }).join('');
  }
  const feedbackLine = slot => `<small class="catalog-feedback" data-catalog-status="${slot}" role="status"></small>`;
  const presetControls = (t = {}) => `<div data-p3="catalog" data-catalog-defaults aria-live="polite">${defaultsPreview(t)}</div>${feedbackLine('defaults')}`;
  // The filter is a view control. Enter must not save the enclosing task,
  // and a query must not enter its draft or mark the editor as changed.
  function templateFilter(rows) {
    if (rows.length < 8) return '';
    return `<div class="catalog-filter" data-p3="catalog">
      <input type="search" form="" name="catalogFilter" autocomplete="off" spellcheck="false" maxlength="160"
        aria-label="查找模板" placeholder="搜模板名、分类或项目">
      <small class="catalog-feedback" data-catalog-count role="status"></small></div>`;
  }
  const templateItems = rows => [['', '选择模板'], ...rows.map(([id, row]) => [id, (row.favorite ? '★ ' : '') + row.name])];
  function filterTemplates(el) {
    const pane = el.closest('[data-catalog-choices]');
    const query = el.value.normalize('NFKC').trim().toLowerCase();
    const rows = templates().filter(([, row]) => {
      if (!query) return true;
      const p = row.project && project(row.project);
      return [row.name, category(row.category)?.name, p && projectName(p)].some(
        name => name && name.normalize('NFKC').toLowerCase().includes(query));
    });
    const ids = new Set(rows.map(([id]) => id));
    for (const b of H.$$('[data-act="catalog-pick"], [data-act="catalog-apply"][data-id]', pane)) {
      (b.closest('.catalog-row') || b).hidden = !ids.has(b.dataset.id);
    }
    const select = $('[name="catalogSource"]', pane);
    if (select) {
      select.innerHTML = H.options(templateItems(rows), select.value);
      select.disabled = !rows.length;
      refresh(select.form);
    }
    $('[data-catalog-count]', pane).textContent = !query ? '' : rows.length ? '找到 ' + rows.length + ' 个模板' : '没有匹配的模板';
  }
  function templateOptions(rows) {
    if (!rows.length) return '';
    const common = rows.filter(([, row]) => row.favorite);
    const quick = common.length ? `<div class="catalog-home">${common.map(([id, row]) => shortcut(id, row, 'catalog-apply')).join('')}</div>` : '';
    return `${templateFilter(rows)}${quick}<div class="catalog-options">${select('套用已有模板', 'catalogSource', templateItems(rows))}
      ${button('catalog-apply', '套用', '', 'subtle', ' data-catalog-selected disabled')}</div>
      <div class="catalog-hint" data-catalog-preview aria-live="polite" hidden></div>`;
  }
  function fields(t) {
    const rows = templates();
    return `<div class="catalog-fields" data-p3="catalog">
      <div class="catalog-options">
        ${select('事项分类', 'category', categoryOptions(t.category), t.category)}
        ${button('catalog-add-category', I('plus', 15) + '分类', '新建分类', 'catalog-chip', ' aria-expanded="false"')}
      </div>
      <div class="catalog-tools" data-catalog-create hidden>
        ${input('新分类名称', 'catalogCategoryName', '', 'text', nameAttrs)}
        ${button('catalog-save-category', '新增并选用', '', 'subtle')}
      </div>
      ${presetControls(t)}
      <details class="catalog-presets" data-catalog-tools>
        <summary>${rows.length ? '我的模板 · ' + rows.length : '用当前设置新建模板'}</summary>
        <div class="catalog-stack">
          <div data-catalog-choices class="catalog-stack">${templateOptions(rows)}</div>
          ${feedbackLine('template')}
          <div class="catalog-tools">
            ${input('用当前设置新建模板', 'catalogTemplateName', '', 'text', nameAttrs + ' placeholder="模板名称"')}
            ${button('catalog-save-template', '存为模板', '', 'subtle')}
          </div>
          <div class="catalog-checks">${check('设为常用', 'catalogFavorite', true)}
            ${check('含事项名称', 'catalogTitle', false)}${check('含备注', 'catalogNote', false)}</div>
          <p class="catalog-hint">${imported(t) ? importedHint : '保存分类、项目、时段、优先色、紧急程度和执行方式。'}套用时保留已写的名称和备注。</p>
        </div>
      </details>
    </div>`;
  }

  function refresh(form) {
    if (!form) return;
    const pane = $('[data-catalog-defaults]', form);
    if (pane) {
      const next = defaultsPreview({category: value(form, 'category'), project: value(form, 'project')});
      if (pane.innerHTML !== next) {
        const focused = pane.contains(document.activeElement) && document.activeElement.dataset.act;
        pane.innerHTML = next;
        if (focused) H.$$('[data-act]', pane).find(b => b.dataset.act === focused)?.focus({preventScroll: true});
      }
    }
    const preview = $('[data-catalog-preview]', form);
    if (preview) {
      const row = template(value(form, 'catalogSource'));
      preview.textContent = row ? describe(row) || '仅有模板名称，尚未设置预填项。' : '';
      preview.hidden = !row;
      $('[data-catalog-selected]', form).disabled = !row;
    }
  }
  function event(ev) {
    const el = ev.target;
    if (el.name === 'catalogFilter' && ev.type === 'input') return filterTemplates(el);
    if (['category', 'project', 'catalogSource'].includes(el.name)) {
      for (const line of H.$$('[data-catalog-status]', el.form)) line.textContent = '';
      refresh(el.form);
    }
  }
  function read(form, vals) {
    const current = value(form, 'category');
    const old = sourceTask(form);
    if (current || old?.category) vals.category = current;
    return true;
  }

  function newTask(initial) {
    const draft = S.view === 'today' && !!S.draft;
    if (draft) initial.title = S.draft;
    H.taskForm('', initial);
    const form = $('#task-form');
    if (draft && form) form.dataset.quick = '1';
  }
  function pick(id) {
    const row = template(id);
    if (!row) return H.toast('这个模板已移除。');
    newTask(presets(row));
  }

  function feedback(form, isTemplate, message) {
    const slot = isTemplate ? 'template' : 'defaults';
    const line = $('[data-catalog-status="' + slot + '"]', form);
    if (line) line.textContent = message;
    else H.toast(message);
  }
  function apply(form, source, isTemplate = false) {
    if (!form || !source) return H.formError('请先选择一个可用的模板或默认值。');
    const fields = presets(source);
    if (fields.start && !fields.end && fields.start === value(form, 'end')) {
      return H.formError('预填的开始时间与当前结束时间相同。请先修改或清除结束时间。');
    }
    let changed = false;
    for (const [key, v] of Object.entries(fields)) {
      const control = form.elements.namedItem(key);
      if (!control || control.value === String(v)) continue;
      if ((key === 'title' || key === 'note') && control.value) continue;
      control.value = String(v);
      changed = true;
      if (key === 'title') control.dispatchEvent(new Event('input', {bubbles: true}));
    }
    if (!changed) return feedback(form, isTemplate, '没有需要更改的预填项。');
    form.dataset.changed = '1';
    const clearTime = $('#clear-time', form), meaning = $('#meaning', form);
    if (clearTime) clearTime.hidden = !(value(form, 'start') || value(form, 'end'));
    if (meaning) meaning.textContent = S.data.settings.legend?.[value(form, 'color')] || '';
    refresh(form);
    feedback(form, isTemplate, '已套用，可继续修改。');
  }

  function checkName(name, kind, id) {
    if (!name || name.length > 80) return '名称需填写 1 至 80 个字符。';
    const rows = S.data[kind] || {};
    if (id && rows[id]?.name === name) return '';
    if (Object.values(rows).some(row => row.name === name)) return '名称重复，请换一个名称。';
    return '';
  }
  function checkSlot(form) {
    if (['start', 'end'].some(k => form.elements.namedItem(k)?.validity?.badInput)) return '请填写完整的时间，或把时间留空。';
    const start = value(form, 'start'), end = value(form, 'end');
    if (end && !start) return '请填写开始时间，或清除结束时间。';
    if (end && start === end) return '起止时间相同。没有固定时长时，请把结束时间留空。';
    return '';
  }
  function readDefaults(form) {
    const out = {};
    for (const key of ['project', 'category', 'color', 'urgency', 'mode', 'start', 'end']) {
      const v = value(form, key);
      if (v !== '') out[key] = key === 'urgency' ? Number(v) : v;
    }
    return out;
  }

  // Save an independent record from the live form without replacing its DOM.
  function inlineSave(form, isTemplate) {
    const nameField = form.elements.namedItem(isTemplate ? 'catalogTemplateName' : 'catalogCategoryName');
    const name = nameField.value.trim();
    const error = checkName(name, isTemplate ? 'templates' : 'categories') || (isTemplate && checkSlot(form));
    if (error) return H.formError(error);
    const row = {name};
    if (isTemplate) {
      const props = readDefaults(form);
      const old = sourceTask(form);
      if (props.project && imported(old) && props.project === old.project && !presets(old).project) delete props.project;
      if (form.elements.catalogTitle.checked) props.title = value(form, 'title');
      if (form.elements.catalogNote.checked) props.note = value(form, 'note');
      Object.assign(row, presets(props), {favorite: form.elements.catalogFavorite.checked});
    }
    const id = H.uidLabel(isTemplate ? 'template' : 'category');
    const accepted = H.change(isTemplate ? '已保存模板，事项仍可编辑' : '已添加分类', d => {
      const rows = isTemplate ? (d.templates ??= {}) : (d.categories ??= {});
      rows[id] = row;
    }, {keepSheet: true});
    if (!accepted) return;
    nameField.value = '';
    const warning = $('.error', form);
    if (warning) warning.hidden = true;
    if (isTemplate) {
      form.elements.catalogTitle.checked = form.elements.catalogNote.checked = false;
      const rows = templates();
      $('[data-catalog-choices]', form).innerHTML = templateOptions(rows);
      $('[data-catalog-tools] summary', form).textContent = '我的模板 · ' + rows.length;
      form.elements.catalogSource.value = id;
    } else {
      form.elements.category.innerHTML = H.options(categoryOptions(id), id);
      $('[data-catalog-create]', form).hidden = true;
      $('[data-act="catalog-add-category"]', form).setAttribute('aria-expanded', 'false');
      form.elements.category.focus();
      form.dataset.changed = '1';
    }
    refresh(form);
    feedback(form, isTemplate, isTemplate ? '已添加模板，事项仍可编辑。' : '已添加并选用新分类。');
  }

  function enter(control) {
    const act = control.name === 'catalogTemplateName' ? 'catalog-save-template' : 'catalog-save-category';
    control.form.querySelector('[data-act="' + act + '"]').click();
  }

  function open() {
    const ts = templates(), cs = categories();
    const heading = (title, action, label) => `<div class="catalog-heading"><h3>${title}</h3>
      ${button(action, I('plus', 15) + label, '', 'subtle')}</div>`;
    const summary = (name, detail, color) => `<strong>${e(name)}</strong><small>${priorityDot(color)} ${e(detail)}</small>`;
    const row = (kind, id, x) => {
      const named = kind === 'template', label = named ? '模板' : '分类';
      const detail = describe(named ? x : x.defaults) || (named ? '未设置预填项' : '仅设置分类');
      const star = named ? iconBtn('catalog-favorite', 'star', (x.favorite ? '取消常用 ' : '设为常用 ') + x.name,
        idk(id) + ` aria-pressed="${!!x.favorite}"`, x.favorite ? 'is-favorite' : '') : '';
      return `<div class="catalog-row">${button(named ? 'catalog-pick' : 'catalog-pick-category',
        summary(x.name, detail, named ? x.color : x.defaults?.color), '用' + label + '「' + x.name + '」新建事项，' + detail, 'catalog-body', idk(id))}${star}
        ${iconBtn('catalog-edit-' + kind, 'edit', '编辑' + label + '「' + x.name + '」', idk(id))}</div>`;
    };
    const projectList = S.data.projects.map(p => {
      const detail = describe(p.defaults) || '尚未设置';
      const body = `<span class="catalog-body">${summary(projectName(p), detail, p.defaults?.color)}</span>${I('chevr', 16)}`;
      return `<div class="catalog-row">${button('catalog-edit-project', body,
        '编辑项目默认值「' + projectName(p) + '」，' + detail, 'catalog-project', idk(p.id))}</div>`;
    }).join('');
    H.sheet('catalog', '分类与模板', `<div class="catalog-panel">
      <section class="catalog-section" data-catalog-choices>
        ${heading('事项模板', 'catalog-new-template', '新建模板')}
        <p class="catalog-hint">点名称新建事项。点星标后，可在今日页直接选用。</p>
        ${templateFilter(ts)}
        <div class="catalog-list">${ts.map(([id, x]) => row('template', id, x)).join('')}</div>
      </section>
      <section class="catalog-section">
        ${heading('事项分类', 'catalog-new-category', '新建分类')}
        <p class="catalog-hint">分类和项目可以分别选择，默认值由你决定是否套用。</p>
        <div class="catalog-list">${cs.map(([id, x]) => row('category', id, x)).join('')}</div>
      </section>
      ${projectList ? `<details class="catalog-presets"><summary>项目默认值</summary>
        <div class="catalog-list">${projectList}</div></details>` : ''}
    </div>`);
  }

  function defaultFields(kind, x) {
    const empty = '不预填';
    const opts = [['', empty], ...S.data.projects.map(p => [p.id, projectName(p)])];
    if (x.project && !project(x.project)) opts.push([x.project, '已移除的项目']);
    return `<div class="catalog-stack">
      ${kind !== 'project' ? select('所属项目', 'project', opts, x.project) : ''}
      ${kind !== 'category' ? select('事项分类', 'category', categoryOptions(x.category, empty), x.category) : ''}
      <div class="pair">${input('开始时间', 'start', x.start, 'time')}${input('结束时间', 'end', x.end, 'time')}</div>
      ${select('优先色', 'color', [['', empty], ...colorOptions()], x.color)}
      <div class="pair">${select('紧急程度', 'urgency', [['', empty], ['0', '无'], ['1', '!'], ['2', '!!'], ['3', '!!!']], String(x.urgency ?? ''))}
        ${select('执行方式', 'mode', [['', empty], ...modeOptions()], x.mode)}</div>
    </div>`;
  }

  const labels = {project: '项目默认值', category: '分类', template: '模板'};
  const lookup = {project, category, template};
  function editor(kind, id = '', initial = {}, fromImport = false) {
    const row = id ? lookup[kind](id) : initial;
    if (!row) return H.toast('记录已移除，请重新打开。');
    const isProject = kind === 'project', named = kind === 'template';
    const label = labels[kind], title = isProject ? label : (id ? '编辑' : '新建') + label;
    const x = named ? row : row.defaults || {};
    const body = `<div class="catalog-stack" data-p3="catalog">
      ${fromImport ? `<p class="catalog-hint">${importedHint}</p>` : ''}
      ${isProject ? '' : input(label + '名称', 'name', row.name, 'text', nameAttrs + ' required')}
      ${named ? `<div class="catalog-checks">${check('设为常用，显示在今日页', 'favorite', !!row.favorite)}</div>
        ${area('事项名称（可留空）', 'title', row.title, 'maxlength="4096" placeholder="留空后每次自由填写"', 2)}` : ''}
      <p class="catalog-hint">${named ? '只预填选中的属性。套用到已有事项时，保留已写的名称和备注。' :
        '选中' + (isProject ? '项目' : '分类') + '后，点「套用' + (isProject ? '项目' : '分类') + '默认值」才会填写。留空可取消预填。'}</p>
      ${defaultFields(kind, x)}
      ${named ? area('预填备注（可留空）', 'note', row.note, 'maxlength="80000"', 3) : ''}
    </div>`;
    H.sheet('catalog-' + kind, title, body, {
      form: 'catalog-' + kind + '-form', back: 'catalog-back', focus: isProject ? '' : '[name="name"]',
      context: isProject ? projectName(row) : '', data: idk(id) + H.key('kind', kind),
      extra: id && !isProject ? iconBtn('catalog-remove-' + kind, 'trash', '删除' + label, idk(id), 'destructive') : ''
    });
  }

  function fromTask(id) {
    const task = S.data.tasks.find(t => t.id === id);
    if (!task) return H.toast('这条事项已移除。');
    editor('template', '', C.fromTask(task, S.data), imported(task));
  }

  function submit(form) {
    const {kind, id} = form.dataset;
    if (!Object.hasOwn(lookup, kind) || (id && !lookup[kind](id))) return H.formError('记录已移除，请重新打开。');
    const named = kind === 'template', isProject = kind === 'project';
    const name = value(form, 'name').trim();
    const error = (!isProject && checkName(name, named ? 'templates' : 'categories', id)) || checkSlot(form);
    if (error) return H.formError(error);
    const defaults = readDefaults(form);
    const row = {name};
    if (named) {
      Object.assign(row, defaults, {favorite: form.elements.favorite.checked});
      const previous = template(id);
      for (const key of ['title', 'note']) {
        const text = value(form, key), old = previous?.[key];
        if (text) row[key] = old?.replace(/\r\n?/g, '\n') === text ? old : text;
      }
    } else if (Object.keys(defaults).length || (id && lookup[kind](id).defaults)) {
      // Keep a previously existing map so other devices can independently
      // add a different field while this editor clears the last old value.
      row.defaults = defaults;
    }
    const key = id || H.uidLabel(kind);
    if (H.change('已保存' + labels[kind], data => {
      if (isProject) {
        const p = data.projects.find(x => x.id === id);
        if (row.defaults) p.defaults = row.defaults;
        else delete p.defaults;
      } else {
        const rows = named ? (data.templates ??= {}) : (data.categories ??= {});
        rows[key] = row;
      }
    })) open();
  }

  function canLeave() {
    return !$('#overlay form[data-changed="1"]') || confirm('离开会放弃未保存的修改。是否继续？');
  }
  function askRemoval(kind, id) {
    const row = lookup[kind](id);
    if (!row || !canLeave()) return;
    const detail = kind === 'category' ? '已有事项会保留，并解除相关事项、模板、重复安排和项目默认值的分类关联。' :
      '用该模板创建的事项会保留。';
    H.ask('删除' + labels[kind] + '「' + row.name + '」？', detail, 'catalog-confirm-' + kind,
      {id, label: '删除', warn: true, back: 'catalog-open'});
  }
  function remove(kind, id) {
    if (!lookup[kind](id)) return;
    if (H.change('已删除' + labels[kind], data => {
      if (kind === 'template') delete data.templates[id];
      else {
        delete data.categories[id];
        for (const t of data.tasks) if (t.category === id) delete t.category;
        for (const t of Object.values(data.templates || {})) if (t.category === id) delete t.category;
        for (const p of data.projects) if (p.defaults?.category === id) delete p.defaults.category;
        H.modules.repeat?.onCategoryDelete?.(data, id);
      }
    })) open();
  }

  function action(act, b) {
    const id = b?.dataset.id || '', form = b?.form;
    switch (act) {
      case 'catalog-open': return open();
      case 'catalog-back': if (canLeave()) open(); return;
      case 'catalog-new-category': return editor('category');
      case 'catalog-new-template': return editor('template');
      case 'catalog-edit-project': return editor('project', id);
      case 'catalog-edit-category': return editor('category', id);
      case 'catalog-edit-template': return editor('template', id);
      case 'catalog-remove-template': return askRemoval('template', id);
      case 'catalog-remove-category': return askRemoval('category', id);
      case 'catalog-confirm-template': return remove('template', id);
      case 'catalog-confirm-category': return remove('category', id);
      case 'catalog-from-task': return fromTask(id);
      case 'catalog-pick': return pick(id);
      case 'catalog-pick-category': if (category(id)) newTask({category: id}); return;
      case 'catalog-apply': return apply(form, template(id || value(form, 'catalogSource')), true);
      case 'catalog-use-category': return apply(form, category(value(form, 'category'))?.defaults);
      case 'catalog-use-project': return apply(form, project(value(form, 'project'))?.defaults);
      case 'catalog-save-template': return inlineSave(form, true);
      case 'catalog-save-category': return inlineSave(form, false);
      case 'catalog-add-category': {
        const pane = $('[data-catalog-create]', form);
        pane.hidden = !pane.hidden;
        b.setAttribute('aria-expanded', String(!pane.hidden));
        if (!pane.hidden) form.elements.catalogCategoryName.focus();
        return;
      }
      case 'catalog-favorite': {
        const row = template(id);
        if (!row) return;
        const query = $('#overlay [name="catalogFilter"]')?.value;
        if (H.change(row.favorite ? '已取消常用' : '已设为常用', d => { d.templates[id].favorite = !row.favorite; })) {
          open();
          const filter = $('#overlay [name="catalogFilter"]');
          if (query && filter) {
            filter.value = query;
            filterTemplates(filter);
          }
          const next = H.$$('[data-act="catalog-favorite"]').find(el => el.dataset.id === id);
          next?.focus();
        }
      }
    }
  }

  function capture(form) {
    if (!Object.hasOwn(lookup, form.dataset.kind)) return null;
    return {kind: form.dataset.kind, id: form.dataset.id || ''};
  }
  function reopen(meta) {
    if (Object.hasOwn(lookup, meta?.kind)) editor(meta.kind, meta.id);
  }
  function restored(form) {
    refresh(form);
    if (value(form, 'catalogTemplateName') || value(form, 'catalogSource') ||
        form.elements.catalogTitle?.checked || form.elements.catalogNote?.checked ||
        form.elements.catalogFavorite?.checked === false) $('[data-catalog-tools]', form).open = true;
    if (value(form, 'catalogCategoryName')) {
      $('[data-catalog-create]', form).hidden = false;
      $('[data-act="catalog-add-category"]', form).setAttribute('aria-expanded', 'true');
    }
  }

  H.modules.catalog = {
    home, fields, read, badge, pick, fromTask, presetControls, refresh, event, enter, action, submit,
    capture, reopen, restored, validate: C.validate, unlinkProject: C.unlinkProject
  };
})();
