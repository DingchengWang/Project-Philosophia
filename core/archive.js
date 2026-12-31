(() => {
  'use strict';

  // The app supplies PhiDate. The resulting document has no runtime dependencies.
  const weekdays = [...'一二三四五六日'];
  const colors = {blue:'蓝色', pink:'粉色', orange:'橙色', purple:'紫色', mint:'薄荷绿'};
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

  // Keep only direct links to this month's tasks. Neither a shared project
  // nor a reference grants access to its other attachments in a reading copy.
  function filesForMonth(files, days) {
    const index = new Map();
    if (!files) return index;
    for (const day of days) for (const task of day.tasks) {
      if (typeof task.id === 'string' && task.id) index.set('tasks:' + task.id, []);
    }
    for (const file of Object.values(files)) {
      if (typeof file?.name !== 'string' || !file.name.trim() || !Number.isSafeInteger(file.size) || file.size < 0) continue;
      for (const [link, active] of Object.entries(file.links || {})) {
        if (active === true && index.has(link)) index.get(link).push({name:file.name, size:file.size});
      }
    }
    return index;
  }

  function fileRows(files) {
    if (!files?.length) return '';
    const rows = files.map(file => `<div><dt><bdi>${text(file.name)}</bdi></dt><dd>${file.size} 字节</dd></div>`);
    return `<div class="work files"><h4>附件 ${files.length} 件（仅列名称和大小）</h4><dl>${rows.join('')}</dl></div>`;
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

  function taskRow(task, {projects, categories, files}) {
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
      task.done ? '✅ 已完成' : '□ 未完成',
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
      task.done && task.completedAt && '勾选完成于 ' + text(task.completedAt).replace('T', ' ')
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
    const { iso, entry, tasks, labels, weekday, filled } = day;
    const currentStage = stage(labels);
    const details = [
      entry.wake && '起床 ' + text(entry.wake),
      entry.run === 'yes' && '已跑步',
      entry.run === 'no' && '未跑步',
      entry.recovery && '恢复日'
    ].filter(Boolean);
    // Sort only the month-local buckets. Untimed entries keep their input order.
    tasks.sort((a, b) => (a.start || '24:00').localeCompare(b.start || '24:00'));
    return `<article id="day-${iso}">
      <header><h3><time datetime="${iso}">${shortDate(iso)}</time> 周${weekdays[weekday]}</h3>
      ${filled ? '<span>日评 ' + stars(entry) + '</span>' : '<span class="muted">无记录</span>'}${counts(labels)}</header>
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
          <span>周评 ${stars(entry)}</span><a href="#month">回到月历 ↑</a></header>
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
      const day = { iso: date, monday, weekday: PhiDate.diff(date, monday), entry, ...bucket,
        filled, labels, baseLabels };
      if (!weeks.has(monday)) weeks.set(monday, []);
      weeks.get(monday).push(day);
      return day;
    });

    const scope = {projects, categories: state.categories, files: filesForMonth(state.files, days)};
    return `<!DOCTYPE html>
<html lang="zh-CN"><head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="format-detection" content="telephone=no">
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
  <footer>Φιλοσοφία　/　${title}　<a href="#month">回到月历 ↑</a></footer>
</main></body></html>`;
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
footer{padding-top:2rem;text-align:center}
@media(max-width:680px){
  main{margin:0}.cover,li{grid-template-columns:minmax(0,1fr)}li{gap:.15rem}
  article,.week{padding:.9rem .5rem}header{gap:.2rem .75rem}.counts{flex-basis:100%}
  nav a{line-height:2.7}
}
@media screen and (max-width:480px){
  .files dl div{display:block}.files dd{font-size:.82rem;color:var(--soft)}.files dl div+div{margin-top:.4rem}
}
@page{margin:15mm}
@media print{
  body,main{background:white;font-size:10pt;margin:0;padding:0;box-shadow:none;max-width:none}
  .cover{display:block}nav,.cover .muted,a{display:none}article:target{outline:none;background:none}
  h1{font-size:25pt;margin:.25em 0}aside,section{margin:1em 0}article{padding:.65em}
  header,.week{break-after:avoid}li,.week,aside{break-inside:avoid}
  strong,.tag,.week{-webkit-print-color-adjust:exact;print-color-adjust:exact}
}`;

  globalThis.PhiArchive = Object.freeze({ month });
})();
