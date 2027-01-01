(() => {
  'use strict';
  const {currentMonth, options} = globalThis.Phi;

  function heading({label, line}) {
    const chars = Array.from(label.trim() || `第 ${line + 1} 行`);
    return chars.length > 48 ? chars.slice(0, 47).join('') + '…' : chars.join('');
  }

  function navigation(sources, month, line = 0) {
    const months = Object.keys(sources).sort().map(id => [id, currentMonth(id)]);
    const sections = [...(sources[month]?.sections || [])].sort((a, b) => a.line - b.line);
    let active;
    const choices = [];
    for (const section of sections) {
      if (section.line <= line) active = section.line;
      choices.push([section.line, heading(section)]);
    }
    const prompt = active == null ? `<option disabled hidden selected value="0">${sections.length ? '选择章节' : '本月暂无目录'}</option>` : '';
    return `<div class="o4-nav">
      <select data-o4-month aria-label="原文月份">${options(months, month)}</select>
      <select data-o4-line aria-label="原文目录"><option value="0">跳到开头</option>${prompt}${options(choices, active)}</select>
    </div>`;
  }

  (globalThis.PhiOrigin4 ??= {}).navigation = navigation;
})();
