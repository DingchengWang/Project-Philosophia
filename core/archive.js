(() => {
  'use strict';

  // PhiDate and PhiArchiveData run at export time only.
  const weekdays = [...'一二三四五六日'];
  const colors = {blue:'蓝色', pink:'粉色', orange:'橙色', purple:'紫色', mint:'薄荷绿'};
  const roles = {image:'图片', glyph:'自定义表情', 'glyph-data':'表情原件', table:'表格', original:'原始附件'};
  const calculationKinds = new Map([['source', '原值'], ['computed', '复算'], ['unavailable', '未能读取']]);
  const marks = {circle:'⭕', cross:'❌'};
  const modes = new Map([['ai', '√ 完全 AI 辅助'], ['mix', '√/ 人机协作'], ['manual', '/ 人工']]);
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const text = s => typeof s === 'string' ? s.replace(/[&<>"']/g, c => entities[c]) : '';
  const color = value => typeof value === 'string' && Object.hasOwn(colors, value) ? value : 'none';
  const shortDate = iso => iso.slice(5).replace('-', '.');
  const note = s => s ? `<p class="note">${text(s)}</p>` : '';

  function stars(entry) {
    const n = entry.rating;
    const score = Number.isInteger(n) && n >= 1 && n <= 5 ? '★'.repeat(n) : '未评';
    return `<span class="stars">${score}${entry.extra ? '“★”' : ''}</span>`;
  }

  function stage(labels) {
    return [labels.term, labels.project, labels.phase].map(text).filter(Boolean).join(' · ');
  }

  function counts(labels) {
    if (!labels.counts.some(Number.isFinite)) return '';
    const values = labels.counts.map(n => Number.isFinite(n) ? n : '—');
    return `<span class="counts">计数 ${values.join(' / ')}</span>`;
  }

  function counterLegend(days, names) {
    if (!days.some(day => day.labels.counts.some(Number.isFinite))) return '';
    const labels = ['A', 'B', 'C'].map((slot, i) =>
      (Array.isArray(names) && text(names[i]).trim()) || '计数 ' + slot);
    return `<p>计数顺序　${labels.join(' / ')}　（— 表示未设置）</p>`;
  }

  function colorLegend(days, defs) {
    // Project colors are independent of the task priority key.
    const seen = new Set();
    for (const day of days) for (const task of day.tasks) {
      seen.add(color(task.color));
      if (task.originalMark === marks.circle) seen.add('circle');
      if (task.originalMark === marks.cross) seen.add('cross');
    }
    const entries = Object.entries({...colors, ...marks}).filter(([key]) => seen.has(key))
      .map(([key, name]) => `<span class="tag ${color(key)}">${name} · ${text(defs?.[key]).trim() || '尚未命名'}</span>`);
    return entries.length ? `<p>事项优先色与原标记　${entries.join('　')}</p>` : '';
  }

  function validFile(file) {
    return typeof file?.name === 'string' && file.name.trim() && Number.isSafeInteger(file.size) && file.size >= 0;
  }

  // Keep only direct links to this month's tasks. Original notes receive
  // their own name/size pairs from the month projection, never the file map.
  function filesForMonth(files, days) {
    const index = new Map();
    if (!files) return index;
    for (const day of days) for (const task of day.tasks) {
      if (typeof task.id === 'string' && task.id) index.set('tasks:' + task.id, []);
    }
    for (const file of Object.values(files)) {
      if (!validFile(file)) continue;
      for (const [link, active] of Object.entries(file.links || {})) {
        if (active === true && index.has(link)) index.get(link).push({name:file.name, size:file.size});
      }
    }
    return index;
  }

  function fileRows(files, original = false) {
    if (!files?.length) return '';
    const rows = files.map(file => {
      const role = Object.hasOwn(roles, file.role) ? roles[file.role] : '';
      const detail = [role, text(file.label)].filter(Boolean).join(' · ');
      const label = detail ? ` <small>${detail}</small>` : '';
      return `<div><dt><bdi>${text(file.name)}</bdi>${label}</dt><dd>${file.size} 字节</dd></div>`;
    });
    const summary = original ? '不含文件内容' : '仅列名称和大小';
    return `<div class="work files"><h4>附件 ${files.length} 件（${summary}）</h4><dl>${rows.join('')}</dl></div>`;
  }

  function originLink(row, {source, prefix}) {
    const origin = row.origin;
    if (!source || origin?.month !== prefix) return '';
    const {line, end} = origin;
    if (!Number.isInteger(line) || !Number.isInteger(end) || line < 0 || end <= line || end > source.lines.length) return '';
    const range = line + 1 === end ? line + 1 : `${line + 1}–${end}`;
    return `<a href="#source-${line + 1}">原文第 ${range} 行</a>`;
  }

  function sourceRun(value, tone, flags) {
    let html = text(value);
    if (flags & 1) html = `<s>${html}</s>`;
    if (flags & 2) html = `<u>${html}</u>`;
    if (flags & 4) html = `<b>${html}</b>`;
    if (flags & 8) html = `<i>${html}</i>`;
    const shade = color(tone);
    return shade === 'none' ? html : `<span class="${shade}">${html}</span>`;
  }

  function groupByLine(items = []) {
    const groups = new Map();
    for (const item of items) {
      if (!groups.has(item.line)) groups.set(item.line, []);
      groups.get(item.line).push(item);
    }
    return groups;
  }

  function sourceTable({line, rows}, index) {
    const caption = `原文第 ${line + 1} 行 · 表格 ${index + 1}`;
    const body = rows.map(row => '<tr>' + row.map(cell => `<td>${text(cell)}</td>`).join('') + '</tr>').join('');
    return `<div class="source-table" role="region" tabindex="0" aria-label="${caption}"><table><caption>${caption}</caption><tbody>${body}</tbody></table></div>`;
  }

  function sourceDetails(line, calculations, links) {
    if (!calculations && !links) return '';
    // Sort the per-line buckets only. Keep addresses as selectable text in
    // the offline copy, including when the original link has a custom title.
    const values = calculations?.sort((a, b) => a.offset - b.offset).map(({kind, value}) =>
      `<p class="source-calc"><b>${calculationKinds.get(kind)}</b> <bdi>${text(value)}</bdi></p>`);
    const addresses = links?.sort((a, b) => a.start - b.start).map(({start, end, href}) =>
      `<p class="source-link"><b>链接</b> <bdi>${text(line.slice(start, end))}</bdi><bdi class="source-address">${text(href)}</bdi></p>`);
    return `<div class="source-details">${values?.join('') || ''}${addresses?.join('') || ''}</div>`;
  }

  function sourceSection(source) {
    if (!source) return '';
    const {title, lines, runs, sections, assets} = source;
    const headings = new Set();
    const index = sections.map(({line, label}) => {
      if (!Number.isInteger(line) || line < 0 || line >= lines.length) return '';
      headings.add(line);
      return `<a href="#source-${line + 1}">${text(label)}</a>`;
    }).join('');
    const files = groupByLine(assets.filter(validFile));
    const tables = groupByLine(source.tables);
    const calculations = groupByLine(source.calculations);
    const links = groupByLine(source.links);
    // Offsets are UTF-16 positions in the unescaped original. Slice before
    // escaping and keep line numbers, list indents and files outside the text.
    let cursor = 0;
    const rows = lines.map((value, i) => {
      let offset = 0, html = '', list = false;
      while (cursor < runs.length && runs[cursor][0] === i) {
        const [, start, end, tone, flags] = runs[cursor++];
        html += text(value.slice(offset, start)) + sourceRun(value.slice(start, end), tone, flags);
        if (flags & 16) list = true;
        offset = end;
      }
      html += text(value.slice(offset));
      const cls = 'source-line' + (list ? ' source-list' : '') + (headings.has(i) ? ' source-heading' : '');
      // Render supplements below the line, retaining every U+FFFC placeholder.
      const details = sourceDetails(value, calculations.get(i), links.get(i));
      const grids = tables.get(i)?.map(sourceTable).join('') || '';
      return `<p id="source-${i + 1}" class="${cls}" data-no="${i + 1}">${html}</p>` + details + grids + fileRows(files.get(i), true);
    }).join('');
    return `<section id="source">
      <header><h2>本月原文${title ? '　·　' + text(title) : ''}</h2><a href="#month">回到月历 ↑</a></header>
      ${index ? `<div class="source-index" role="navigation" aria-label="原文目录">${index}</div>` : ''}
      ${rows}
    </section>`;
  }

  function followRows(task) {
    if (!task.followLog) return '';
    // A saved timestamp can cross midnight. The user-entered date determines
    // the month, independently of the task's current follow-up status.
    const month = task.date.slice(0, 7);
    const rows = Object.values(task.followLog)
      .filter(row => PhiDate.isDate(row?.date) && row.date.startsWith(month))
      .sort((a, b) => b.date.localeCompare(a.date) || Date.parse(b.at) - Date.parse(a.at));
    if (!rows.length) return '';
    return `<div class="work log"><h4>本月跟进记录</h4>${rows.map(row => `
      <div class="meta"><span>${row.date}</span>
        ${PhiDate.isDate(row.next) ? '<span>原定下次跟进 ' + row.next + '</span>' : ''}
        ${row.at ? '<span>保存于 ' + text(row.at).replace('T',' ') + '</span>' : ''}
      </div>${note(row.note)}`).join('')}</div>`;
  }

  function monthReview(entry, dates) {
    if (entry?.kind !== 'month' || entry.start !== dates[0] || entry.end !== dates.at(-1)) return '';
    const label = text(entry.label);
    return `<section class="review">
      <h2>月度回顾${label ? '　·　' + label : ''}</h2>
      ${note(entry.note)}
      ${entry.goals ? '<h3>目标</h3>' + note(entry.goals) : ''}
    </section>`;
  }

  function taskRow(task, scope) {
    const {projects, categories, files} = scope;
    const project = task.project && projects.get(task.project);
    const projectColor = color(project?.color);
    const priority = color(task.color);
    const category = task.category && categories && Object.hasOwn(categories, task.category) &&
      text(categories[task.category]?.name);
    const repeated = task.seriesId && PhiDate.isDate(task.seriesDate);
    const urgent = [1, 2, 3].includes(task.urgency) ? '!'.repeat(task.urgency) : '';
    const start = text(task.start);
    const end = text(task.end);
    const span = start && end
      ? `${start} – ${end < start ? '次日 ' : ''}${end}`
      : start || (end ? '至 ' + end : '未定时');
    const metadata = [
      task.done === true ? '✅ 已完成' : task.done === false ? '□ 未完成' : '完成状态未记录',
      task.follow && `↩︎ 待跟进 ${text(task.followDate)}`,
      urgent && `<b class="urgent">${urgent}</b>`,
      modes.get(task.mode),
      colors[priority] && '优先色 ' + colors[priority],
      Object.values(marks).includes(task.originalMark) && '原标记 ' + task.originalMark,
      project && `项目 <span class="tag ${projectColor}">${text(project.name) || '未命名'}${colors[projectColor] ? ' · ' + colors[projectColor] : ''}</span>`,
      category && '分类 ' + category,
      repeated && (task.seriesException ? '重复事项 · 此次已调整' : '重复事项'),
      task.due && '截止 ' + text(task.due).replace('T', ' '),
      task.done && (PhiDate.isDate(task.completedOn) ? '完成日 ' + task.completedOn : '完成日未记录'),
      task.done && task.completedAt && '勾选完成于 ' + text(task.completedAt).replace('T', ' '),
      originLink(task, scope)
    ];
    return `<li><span class="time">${span}</span>
      <div><strong class="${priority}">${text(task.title) || '无标题事项'}</strong>
      <div class="meta">${metadata.filter(Boolean).map(s => `<span>${s}</span>`).join('')}</div>
      ${note(task.note)}${followRows(task)}${fileRows(files.get('tasks:' + task.id))}</div></li>`;
  }

  function workRows({ iso, work, otherMinutes, minutes }) {
    if (minutes === null) return '';
    const row = (label, value) => `<div><dt>${label}</dt><dd>${value} 分钟</dd></div>`;
    const rows = work.map(item => {
      const planned = item.date === iso ? '' : ` <small>（${shortDate(item.date)} 计划）</small>`;
      return row((text(item.title) || '无标题事项') + planned, item.minutes);
    });
    if (otherMinutes !== null) rows.push(row('跨月事项', otherMinutes));
    return `<div class="work"><h4>本人投入　${minutes} 分钟</h4><dl>${rows.join('')}</dl></div>`;
  }

  function dayRow(day, scope, weekStage) {
    const { iso, entry, tasks, labels, weekday, filled, runGap } = day;
    const currentStage = stage(labels);
    const run = entry.run === 'yes' ? '已跑步' : entry.run === 'no' ? '未跑步' : '';
    const details = [
      entry.wake && '起床 ' + text(entry.wake),
      Number.isInteger(runGap) && runGap > 0 ? `未跑第 ${runGap} 天` : run,
      entry.recovery && '恢复日'
    ].filter(Boolean);
    // Sort only the month-local buckets. Untimed entries keep their input order.
    tasks.sort((a, b) => (a.start || '24:00').localeCompare(b.start || '24:00'));
    return `<article id="day-${iso}">
      <header><h3><time datetime="${iso}">${shortDate(iso)}</time> 周${weekdays[weekday]}</h3>
      ${filled ? '<span>日评 ' + stars(entry) + '</span>' : '<span class="muted">无记录</span>'}${counts(labels)}${originLink(entry, scope)}</header>
      ${currentStage !== weekStage ? `<p class="stage">${currentStage || '未设阶段'}</p>` : ''}
      ${details.length ? `<p class="habits">${details.join('　·　')}</p>` : ''}
      ${note(entry.note)}
      ${tasks.length ? `<ul>${tasks.map(t => taskRow(t, scope)).join('')}</ul>` : ''}
      ${workRows(day)}
    </article>`;
  }

  function weekSection(days, weekly, scope) {
    const start = days[0].monday;
    const end = PhiDate.add(start, 6);
    const entry = weekly?.[start] || {};
    const heading = stage(days[0].baseLabels);
    const years = start.slice(0, 4) === end.slice(0, 4) ? '' :
      ` <small>（${start.slice(0, 4)} 至 ${end.slice(0, 4)} 年）</small>`;
    return `<section>
      <div class="week">
        <header><h2>${shortDate(start)} – ${shortDate(end)}${years}</h2>
          <span>周评 ${stars(entry)}</span>${originLink(entry, scope)}<a href="#month">回到月历 ↑</a></header>
        ${heading ? `<p class="stage">${heading}</p>` : ''}
        ${note(entry.note)}
      </div>
      ${days.map(d => dayRow(d, scope, heading)).join('')}
    </section>`;
  }

  function calendar(days) {
    const headings = weekdays.map(w => `<span>${w}</span>`).join('');
    const space = '<span></span>'.repeat(days[0].weekday);
    const links = days.map(({ iso, filled }) =>
      `<a href="#day-${iso}" class="${filled ? 'filled' : 'empty'}" aria-label="${iso} ${filled ? '有记录' : '无记录'}">${Number(iso.slice(-2))}</a>`);
    return `<nav aria-label="按日期跳转">${headings}${space}${links.join('')}</nav>`;
  }

  function month(state, iso) {
    if (!PhiDate.isDate(iso) || iso < '1901-01-01' || iso > '2199-12-31') {
      throw new RangeError('请选择 1901 年至 2199 年之间的有效日期。');
    }
    const prefix = iso.slice(0, 7);
    const title = `${prefix.slice(0, 4)} 年 ${Number(prefix.slice(5))} 月`;
    // Use an exact set of in-month dates, even for partially visible weeks.
    const dates = PhiDate.grid(iso).filter(date => date.startsWith(prefix));
    const buckets = new Map(dates.map(date => [date, {
      tasks: [], work: [], otherMinutes: null, minutes: null
    }]));
    const totals = { tasks: 0, done: 0, follow: 0, minutes: 0, recordedDays: 0 };
    for (const task of state.tasks || []) {
      const planned = buckets.get(task.date);
      if (planned) {
        planned.tasks.push(task);
        totals.tasks++;
        if (task.done) totals.done++;
        if (task.follow) totals.follow++;
      }
      // Attribute time only to its logged date. For other months' tasks keep
      // just one anonymous daily sum, including an explicitly logged zero.
      if (!task.workLog || typeof task.workLog !== 'object' || Array.isArray(task.workLog)) continue;
      if (!planned && !PhiDate.isDate(task.date)) continue;
      for (const [date, minutes] of Object.entries(task.workLog)) {
        const actual = buckets.get(date);
        if (!actual || !Number.isInteger(minutes) || minutes < 0 || minutes > 1440) continue;
        if (planned) actual.work.push({date: task.date, title: task.title, minutes});
        else actual.otherMinutes = (actual.otherMinutes ?? 0) + minutes;
        if (actual.minutes === null) totals.recordedDays++;
        actual.minutes = (actual.minutes ?? 0) + minutes;
        totals.minutes += minutes;
      }
    }
    const projects = new Map((state.projects || []).map(p => [p.id, p]));
    const weeks = new Map();
    // Single-day corrections must not relabel the entire week. Keep the
    // first in-month day's ordinary labels even in a partial week.
    const baseRules = {...state.rules, overrides: undefined};
    const days = dates.map(date => {
      const monday = PhiDate.monday(date);
      const entry = state.daily?.[date] || {};
      const bucket = buckets.get(date);
      const baseLabels = PhiDate.labels(date, baseRules);
      const labels = state.rules?.overrides?.[date] ? PhiDate.labels(date, state.rules) : baseLabels;
      const adjusted = labels !== baseLabels && (
        ['term', 'project', 'phase'].some(key => labels[key] !== baseLabels[key]) ||
        labels.counts.some((value, i) => value !== baseLabels.counts[i])
      );
      const filled = Boolean(bucket.tasks.length || bucket.minutes !== null || entry.note || entry.rating || entry.extra ||
        entry.wake || entry.run || entry.recovery || adjusted);
      // A run gap may start before this month. Only its count enters the copy.
      const runGap = globalThis.PhiRunGap?.days(state, date);
      const day = { iso: date, monday, weekday: PhiDate.diff(date, monday), entry, ...bucket,
        filled, labels, baseLabels, runGap };
      if (!weeks.has(monday)) weeks.set(monday, []);
      weeks.get(monday).push(day);
      return day;
    });

    const source = state.sources && Object.hasOwn(state.sources, prefix)
      ? PhiArchiveData.month(state, iso).sources?.[prefix] : undefined;
    const scope = {projects, categories: state.categories, files: filesForMonth(state.files, days), source, prefix};
    const html = `<!DOCTYPE html>
<html lang="zh-CN"><head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no, url=no">
<title>${title} · Φιλοσοφία 月度归档</title>
<style>${styles}</style>
</head><body>
<main id="month">
  <div class="cover">
    <div><div class="eyebrow">Φιλοσοφία　/　月度归档</div>
      <h1>${title}</h1>
      <div class="summary">本月计划事项　·　按当前勾选状态统计</div>
      <p>共 ${totals.tasks} 项　·　已完成 ${totals.done} 项　·　待跟进 ${totals.follow} 项</p>
      <p>本人投入　${totals.recordedDays ? `${totals.minutes} 分钟（实记 ${totals.recordedDays} 天）` : '未记录'}</p>
      <p class="muted">只读副本　·　月历中绿色日期有记录</p>
      ${source ? `<a href="#source">本月原文（${source.lines.length} 行）</a>` : ''}
    </div>
    ${calendar(days)}
  </div>
  <aside aria-label="符号说明">
    <h2>符号说明</h2>
    <p>□ 未完成　✅ 已完成　<span>↩︎ 待跟进（可与已完成并存）</span>　<span>!、!!、!!! 紧急程度依次递增</span></p>
    <p>${[...modes.values()].join('　')}　<span>★ 日评或周评（最多五星）</span>　<span>“★” 额外星</span></p>
    ${totals.recordedDays ? '<p>本人投入按实际记录的日期汇总。计划在其他月份的事项只显示当天合计分钟数。</p>' : ''}
    ${counterLegend(days, state.settings?.counterNames)}
    ${colorLegend(days,state.settings?.legend)}
  </aside>
  ${monthReview(state.reflections?.['month-' + prefix], dates)}
  ${Array.from(weeks.values(), group => weekSection(group, state.weekly, scope)).join('')}
  ${sourceSection(source)}
  <footer>Φιλοσοφία　/　${title}　<a href="#month">回到月历 ↑</a></footer>
</main></body></html>`;
    globalThis.PhiArchive3?.portable?.(html);
    return html;
  }

  const styles = `
*{box-sizing:border-box}
:root{--ink:#243b32;--pine:#215849;--soft:#586b61;--rule:#dadfd6;--paper:#fffdf7}
body{margin:0;background:#f1efe7;color:var(--ink);font:16px/1.65 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
main{max-width:920px;margin:2rem auto;padding:clamp(1rem,5vw,3.5rem);background:var(--paper);border-top:5px solid var(--pine);box-shadow:0 12px 40px #243b320b}
h1,h2,h3,p,ul{margin:0}h1,h2,h3,.eyebrow,footer{font-family:Georgia,"Songti SC",SimSun,serif;color:var(--pine)}
h1{font-size:clamp(2rem,5vw,3.3rem);line-height:1.25;margin:.45em 0}h2{font-size:1.32rem}h3{font-size:1.1rem}
h3 time{font-size:1.25rem;margin-right:.5rem}
a{color:var(--pine);text-underline-offset:4px}
.cover{display:grid;grid-template-columns:1fr 43%;gap:1.5rem;align-items:center}
.eyebrow,footer{font-size:.85rem;letter-spacing:.12em}
.summary,.work h4{font-size:.9rem;font-weight:600;color:var(--pine)}
.muted,.counts,.time,.meta,aside{color:var(--soft);font-size:.88rem}.cover .muted{margin-top:.4rem}
nav{display:grid;grid-template-columns:repeat(7,1fr);gap:3px;text-align:center;font-size:.88rem}
nav span{font-size:.78rem;color:var(--soft)}nav a{line-height:2.35;text-decoration:none;border-radius:4px}
nav .empty{color:var(--soft)}nav .filled{background:#dcebe0;color:var(--pine);font-weight:700}
nav a:hover,nav a:focus-visible{background:var(--pine);color:white}
aside{border-block:1px solid var(--rule);margin:1.5rem 0;padding:1rem 0}aside h2{font-size:1rem;margin-bottom:.25rem}
aside span{display:inline-block;max-width:100%}aside .tag{margin-top:.25rem}
.review h2,.review h3{break-after:avoid}.review h3{margin-top:1rem}
section{margin-top:2rem}.week{background:#eaf0e7;border-left:3px solid var(--pine);padding:.85rem 1rem}
header,.meta{display:flex;align-items:baseline;flex-wrap:wrap;gap:.25rem 1rem}
header a,.counts{margin-left:auto;font-size:.85rem}
.stage{font-weight:600;color:var(--pine);margin-top:.2rem;text-wrap:balance}
.stars{color:#895c19;letter-spacing:.05em;font-size:.9rem}
article{padding:1rem;border-bottom:1px solid var(--rule);scroll-margin-top:.5rem}
article:target{outline:2px solid var(--pine);background:#f6f9f2}
.habits{font-size:.9rem;margin-top:.4rem}.note{white-space:pre-wrap;margin-top:.45rem}
.work{border-left:2px solid #b9d1c1;margin-top:.8rem;padding-left:.8rem;font-size:.9rem}
.work h4,.work dl,.work dd{margin:0}.work h4{break-after:avoid}
.work dl div{display:flex;justify-content:space-between;gap:1rem;break-inside:avoid}
.work dd{white-space:nowrap}.work small{color:var(--soft)}
.log .meta{break-after:avoid}.log .note{margin-top:0}.log .note+.meta{margin-top:.55rem}
ul{list-style:none;padding:0}
li{display:grid;grid-template-columns:7.5rem minmax(0,1fr);gap:.6rem;padding-top:.85rem}
li+li{border-top:1px dashed var(--rule);margin-top:.85rem}
strong{white-space:pre-wrap;font-size:1.05rem}.meta{margin-top:.25rem;gap:.15rem .85rem}.urgent{color:#9d431f}
.blue{background:#e0edfd}.pink{background:#fbe4ec}.orange{background:#fcebd5}.purple{background:#ece6fa}.mint{background:#dbf1e7}
strong:not(.none),.tag{padding:.1em .3em;border-radius:3px;-webkit-box-decoration-break:clone;box-decoration-break:clone}
#source header{margin-bottom:1rem}
.source-index{display:flex;flex-wrap:wrap;gap:.45rem 1rem;font-size:.9rem;margin-bottom:1rem}
.source-line{position:relative;padding-left:3.4rem;min-height:1.65em;white-space:pre-wrap;white-space:break-spaces;scroll-margin-top:1rem}
.source-line::before{content:attr(data-no);position:absolute;left:0;width:2.7rem;text-align:right;color:var(--soft);font-size:.78em;line-height:2.1}
.source-line:target{background:#eaf0e7;outline:2px solid var(--pine)}
.source-list{padding-left:4.4rem}
.source-heading{border-top:1px solid var(--rule);margin-top:1rem;break-after:avoid}
#source .files,.source-details{margin:.35rem 0 .85rem 3.4rem}
.source-details{border-left:2px solid #b9d1c1;padding-left:.8rem;font-size:.9rem;break-before:avoid}
.source-details p{break-inside:avoid}.source-details p+p{margin-top:.3rem}
.source-details b{color:var(--pine);margin-right:.35rem}.source-details bdi{white-space:pre-wrap}
.source-address{display:block;color:var(--soft);direction:ltr;-webkit-user-select:all;user-select:all}
.source-table{overflow-x:auto;margin:.35rem 0 1rem 3.4rem;font-size:.9rem}
.source-table table{width:100%;border-collapse:collapse}
.source-table caption{text-align:left;color:var(--pine);font-weight:600;padding-bottom:.25rem}
.source-table td{border:1px solid var(--rule);vertical-align:top;padding:.35rem .6rem;min-width:6rem;white-space:pre-wrap;white-space:break-spaces}
footer{padding-top:2rem;text-align:center}footer a{white-space:nowrap}
@media(max-width:680px){
  main{margin:0}.cover,li{grid-template-columns:minmax(0,1fr)}li{gap:.15rem}
  article,.week{padding:.9rem .5rem}header{gap:.2rem .75rem}.counts{flex-basis:100%}
  nav a{line-height:2.7}
}
@media screen and (max-width:480px){
  .files dl div{display:block}.files dd{font-size:.82rem;color:var(--soft)}.files dl div+div{margin-top:.4rem}
  .source-table{margin-left:0}
}
@page{margin:15mm}
@media print{
  body,main{background:white;font-size:10pt;margin:0;padding:0;box-shadow:none;max-width:none}
  .cover{display:block}nav,.cover .muted,a,.source-index{display:none}article:target,.source-line:target{outline:none;background:none}
  h1{font-size:25pt;margin:.25em 0}aside,section{margin:1em 0}article{padding:.65em}
  header,.week{break-after:avoid}li,.week,aside{break-inside:avoid}
  .source-table{overflow:visible;margin-left:0}.source-table table{table-layout:fixed}
  .source-table td{min-width:0;padding:.2em}.source-table tr{break-inside:avoid}
  strong,.tag,.week,.source-line span{-webkit-print-color-adjust:exact;print-color-adjust:exact}
}`;

  globalThis.PhiArchive = Object.freeze({ month });
})();
