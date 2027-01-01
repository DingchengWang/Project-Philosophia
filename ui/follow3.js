(() => {
  'use strict';
  const H = globalThis.Phi, F = globalThis.PhiFollow3;
  const {D, S, I, e, key, idk, button, iconBtn, fullShort, input, area, select, dateAttrs} = H;
  const follow = [
    ['late', '逾期跟进', 'flag'], ['today', '今日跟进', 'today'],
    ['upcoming', '即将跟进', 'calendar'], ['undated', '日期待定', 'hour']
  ];
  const extra = [
    ['deadlines', '截止提醒', 'clock'], ['past', '往日未完', 'list'], ['history', '已结束', 'book'],
    ['imported', '历史事项', 'calendar']
  ];
  const choices = [['all', '全部跟进'], ...follow, ...extra];
  const operations = [
    ['log', '记录进展'], ['schedule', '安排下次跟进'],
    ['pause', '暂不定期'], ['finish', '结束跟进']
  ];
  const messages = {log: '已记录进展', schedule: '已安排下次跟进', pause: '已移至日期待定', finish: '已结束跟进，保留进展记录'};
  const clearsDate = op => op === 'pause' || op === 'finish';
  const taskLabel = t => H.mark(t.title,t.color,t) + H.modeSymbol(t) + (H.modules.catalog?.badge(t) || '');
  const count = n => `<span class="f3-count">${n}</span>`;
  const due = (day = D.today()) => F.due(S.data, day);
  const reminders = (day = D.today()) => F.reminders(S.data, day);
  const reset = () => { S.followFilter = 'all'; };

  function meta(t, day) {
    const parts = [], project = H.proj(t.project);
    const add = (s, alert = false) => parts.push(`<span${alert ? ' class="f3-alert"' : ''}>${e(s)}</span>`);
    if (t.follow) {
      const old = F.isHistorical(t, day, 'followDate');
      const late = !old && t.followDate && t.followDate < day;
      if (old) add(t.followDate ? '原跟进日 ' + fullShort(t.followDate) : '原记录未注明跟进日期');
      else add(!t.followDate ? '跟进日待定' : t.followDate === day ? '今天跟进' :
        fullShort(t.followDate) + (late ? ' 跟进已逾期' : ' 跟进'), late);
    }
    if (t.due) {
      const d = t.due.slice(0, 10), old = F.isHistorical(t, day, 'due');
      const when = (d === day ? '今天' : fullShort(d)) + ' ' + t.due.slice(11);
      add(old ? '原截止时间 ' + when : when + ' 截止', !old && !t.done && d <= day);
    }
    const time = t.start ? H.timeSpan(t) : t.end ? t.end + ' 结束' : '';
    add((F.isHistorical(t, day, 'date') ? '原计划 ' : '计划 ') + fullShort(t.date) + (time ? ' ' + time : ''));
    if (project) add(project.name);
    if (S.data.settings.legend?.[t.color]) add(H.legendName(t.color));
    return `<span class="f3-meta">${parts.join('')}</span>`;
  }

  function card(t, day) {
    const attrs = idk(t.id), latest = F.history(t)[0];
    const urgent = (t.follow && t.followDate && t.followDate < day && !F.isHistorical(t, day, 'followDate')) ||
      (!t.done && t.due && t.due.slice(0, 10) < day && !F.isHistorical(t, day, 'due'));
    const journal = latest ? button('follow3-log', e(fullShort(latest.date) + ' · ' + latest.note),
      '查看进展 · ' + t.title, 'f3-latest', attrs) : '';
    return `<article class="f3-card${urgent ? ' f3-urgent' : ''}"${key('task', t.id)}>
      <div class="f3-row${t.done ? ' done' : ''}">
        ${button('toggle', t.done ? I('check', 14) : '', (t.done ? '标为未完成 · ' : '完成 · ') + t.title,
          'tick', attrs + ` aria-pressed="${!!t.done}"`)}
        ${button('edit-task', `<span class="f3-title">${taskLabel(t)}</span>${meta(t, day)}`,
          '', 'f3-task', attrs + ' title="编辑事项"')}
        ${iconBtn('task-menu', 'more', '更多 · ' + t.title, attrs)}
      </div>
      <div class="f3-bottom">${journal}
        ${H.modules.origin4?.link(t) || ''}
        ${button('follow3-log', I('write', 15) + (t.follow ? '记进展' : latest ? '恢复跟进' : '加入跟进'),
          '', 'subtle small', attrs)}
        ${t.follow ? button('follow3-schedule', I('calendar', 15) + (t.followDate ? '改期' : '定日期'),
          '', 'text-button', attrs) : ''}
      </div></article>`;
  }

  function group([k, label, icon], tasks, day) {
    if (!tasks.length) return '';
    const groupId = 'follow3-' + k, limit = S.visibleGroups[groupId] || 60;
    const more = limit < tasks.length ? button('more-rows', '继续显示 ' + Math.min(tasks.length - limit, 60) + ' 条' +
      I('down', 15), '', 'text-button more-rows', key('group', groupId)) : '';
    const note = k === 'imported' ? '<p class="f3-explainer">这些历史事项未标记完成，或仍有跟进安排。需要继续跟进时，可在这里记录进展或重新安排日期。</p>' : '';
    return `<section class="f3-group"><h2>${I(icon, 17)}${label}${count(tasks.length)}</h2>${note}
      <div class="f3-list">${tasks.slice(0, limit).map(t => card(t, day)).join('')}</div>${more}</section>`;
  }

  function view() {
    const day = D.today(), groups = F.groups(S.data, day), totals = F.counts(groups);
    // Reminders never add items to the active follow-up list or its badge.
    groups.history = S.data.tasks.filter(t => !t.follow && t.followLog && Object.keys(t.followLog).length);
    const selected = choices.some(([k]) => k === S.followFilter) ? S.followFilter : 'all';
    if (selected === 'history') {
      const recent = new Map(groups.history.map(t => [t.id, F.history(t)[0].date]));
      groups.history.sort((a, b) => recent.get(b.id).localeCompare(recent.get(a.id)));
    }
    const visible = choices.filter(([k]) => k !== 'imported' || groups.imported.length || selected === k);
    const filters = visible.map(([k, title]) => button('follow3-filter',
      title + count(k === 'all' ? totals.follow : groups[k].length), '',
      'f3-filter' + (selected === k ? ' active' : ''), key('value', k) + ` aria-pressed="${k === selected}"`)).join('');
    const sections = (selected === 'all' ? follow : choices.filter(([k]) => k === selected))
      .map(item => group(item, groups[item[0]], day)).join('');
    const empty = selected === 'all' ? H.empty('follow', '暂无待跟进的事项',
      groups.imported.length ? '可在「历史事项」中查看旧记录，选择需要继续跟进的事项。' :
        '可从「截止提醒」或「往日未完」加入跟进，也可在事项详情中开启「后续跟进」。') :
      H.empty('done', '这里暂时没有事项', selected === 'history' ? '结束跟进后，有进展记录的事项可在这里查看和恢复。' : '');
    const summary = totals.total ?
      '当前共 ' + totals.total + ' 件事，其中 ' + totals.follow + ' 项正在跟进，' + totals.reminders + ' 项有待办提醒。' :
      '当前没有跟进安排或待办提醒。';
    return `<div class="wide-page f3">${H.head('跟进', summary)}
      <div class="f3-filters" role="group" aria-label="筛选跟进与提醒">${filters}</div>${sections || empty}</div>`;
  }

  function history(t) {
    const rows = F.history(t);
    if (!rows.length) return '';
    return `<section class="f3-history"><h3>进展记录 · ${rows.length}</h3>
      <ol role="list">${rows.map(row => `<li><time datetime="${e(row.date)}">${e(fullShort(row.date))}</time>
        <p>${e(row.note)}</p>${row.next ? `<small>当时计划下次跟进 · ${e(fullShort(row.next))}</small>` : ''}</li>`).join('')}</ol></section>`;
  }

  function fromTask(id, op = 'log') {
    const t = H.find('tasks', id);
    if (!t) return H.toast('找不到这条事项，请重新选择。');
    const day = D.today(), hidden = clearsDate(op) ? ' hidden' : '';
    const next = t.follow && !F.isHistorical(t, day, 'followDate') ? t.followDate || '' : '';
    const short = (n, title) => button('follow3-day', title, '', 'text-button', key('days', n) +
      (n && !H.allowedDate(D.add(day, n)) ? ' disabled' : ''));
    const body = `<div class="f3-edit" data-p3="follow3">
      <h3 class="f3-title">${taskLabel(t)}</h3>${meta(t, day)}
      <div class="pair">${input('记录日期', 'date', day, 'date', dateAttrs + ' required')}
        ${select('跟进安排', 'operation', operations, op)}</div>
      ${area('进展或说明（可留空）', 'note', '', 'maxlength="2000" placeholder="记录这次进展和下一步"', 3)}
      <div data-f3-next${hidden}>${input('下次跟进日期', 'next', next, 'date',
        dateAttrs + (op === 'schedule' ? ' required' : hidden ? ' disabled' : ''))}</div>
      <div class="inline-tools" data-f3-next${hidden}>${short(1, '明天')}${short(7, '一周后')}${short(0, '待定')}</div>
      <p class="help" data-f3-hint aria-live="polite">${hint(op)}</p>
      ${history(t)}</div>`;
    H.sheet('follow3-log', '跟进记录', body, {form: 'follow3-log-form', save: '保存记录',
      data: idk(id), focus: op === 'schedule' ? '[name=next]' : ''});
  }

  function hint(op) {
    if (op === 'finish') return '结束后可从「已结束」查看历史和恢复跟进。本次完成状态不变。';
    if (op === 'pause') return '移至「日期待定」，暂停跟进提醒。事项的截止时间保持不变。';
    if (op === 'schedule') return '选择下次跟进的日期。事项原来的计划时间和完成状态保持不变。';
    return '保存后继续跟进。下次日期留空时，事项归入「日期待定」。';
  }

  function restored(form) {
    const op = form.elements.operation.value;
    for (const row of H.$$('[data-f3-next]', form)) row.hidden = clearsDate(op);
    form.elements.next.disabled = clearsDate(op);
    form.elements.next.required = op === 'schedule';
    H.$('[data-f3-hint]', form).textContent = hint(op);
  }

  function submit(form) {
    const {date, note, next, operation} = form.elements;
    const task = H.find('tasks', form.dataset.id), op = operation.value;
    if (!task) return H.formError('事项已变化，请重新选择。');
    if (!Object.hasOwn(messages, op)) return H.formError('请选择有效的跟进安排。');
    if (!H.allowedDate(date.value)) return H.formError('请选择有效的记录日期。');
    if (op === 'schedule' && !next.value) return H.formError('请选择下次跟进日期。');
    if (!clearsDate(op) && next.value && !H.allowedDate(next.value)) return H.formError('请选择有效的下次跟进日期。');
    if (note.value.length > 2000) return H.formError('进展或说明限 2000 个字符。');
    const entry = {action: op, date: date.value, note: note.value, next: clearsDate(op) ? '' : next.value};
    return H.change(messages[op], data => F.apply(data.tasks.find(t => t.id === task.id),
      entry, new Date().toISOString(), H.uid()));
  }

  function action(a, b) {
    const {value, id, days} = b.dataset;
    if (a === 'follow3-filter' && choices.some(([k]) => k === value)) {
      const keepFocus = b.ownerDocument?.activeElement === b;
      S.followFilter = value;
      H.render(true);
      if (keepFocus) H.$('.f3-filter.active')?.focus({preventScroll: true});
    }
    const operation = a.slice('follow3-'.length);
    if (a.startsWith('follow3-') && Object.hasOwn(messages, operation)) return fromTask(id, operation);
    if (a === 'follow3-day' && ['0', '1', '7'].includes(days)) {
      const form = b.form;
      form.elements.next.value = days === '0' ? '' : D.add(D.today(), Number(days));
      if (days === '0') form.elements.operation.value = 'pause';
      form.dataset.changed = '1';
      restored(form);
    }
  }

  H.modules.follow3 = {
    view, action, submit, fromTask, due, reminders, reset,
    capture: form => ({id: form.dataset.id}),
    reopen: meta => fromTask(meta.id),
    restored,
    event(ev) { if (ev.target.name === 'operation') restored(ev.target.form); }
  };
})();
