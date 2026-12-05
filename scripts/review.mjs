const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

export function reviewEntries(result) {
  const entries = [];
  for (const [key, label] of [['sourceRun', '原始导出'], ['implementation', '指定实现']]) {
    const stage = result[key];
    for (const [region, name] of [['first', '首屏'], ['full', '全页']]) {
      const file = stage?.screenshots?.[region];
      if (!file) continue;
      entries.push({
        title: `${result.job.title} · ${label}${name}`,
        score: stage.differences?.[region]?.matchPercent,
        file,
        ...stage.proofSizes?.[region],
      });
    }
  }
  return entries;
}

export function renderReview(title, entries) {
  const rows = entries.map((entry) => {
    const dimensions = entry.width && entry.height ? `${entry.width} × ${entry.height} px` : '';
    const score = Number.isFinite(entry.score) ? `${entry.score.toFixed(2)}%` : '未验证';
    return `<li class="row">
      <div><span class="name">${escape(entry.title)}</span> <small>${escape(dimensions)}</small></div>
      <div class="controls"><strong title="像素一致率">${escape(score)}</strong>
        <button type="button" aria-label="查看高清图 ${escape(entry.title)}" data-preview="${escape(entry.file)}" data-title="${escape(entry.title)}" data-size="${escape(dimensions)}">查看高清图</button>
        <noscript><a href="${escape(entry.file)}">打开 PNG</a></noscript>
      </div>
    </li>`;
  }).join('\n');
  return `<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(title)}</title>
<style>
  :root { font: 16px/1.5 system-ui, sans-serif; color: #17252c; background: #f5f7f7; }
  body { margin: 0; }
  main { max-width: 58rem; padding: 2rem 1rem; margin: auto; }
  h1 { margin: 0 0 1rem; font-size: clamp(1.35rem,4vw,2rem); }
  ul { margin: 0; padding: 0; list-style: none; background: #fff; border: 1px solid #dbe4e5; border-radius: .65rem; }
  .row { display: flex; align-items: center; flex-wrap: wrap; justify-content: space-between; gap: .6rem 1rem; padding: .8rem 1rem; }
  .row + .row { border-top: 1px solid #dbe4e5; }
  .name { font-weight: 600; }
  small { color: #4b5c62; }
  .controls, .toolbar { display: flex; align-items: center; flex-wrap: wrap; gap: .65rem; }
  strong { font-variant-numeric: tabular-nums; }
  button { color: #fff; background: #1c5352; border: 1px solid #1c5352; padding: .4rem .7rem; border-radius: .35rem; font: inherit; cursor: pointer; }
  button:focus-visible, a:focus-visible, .image-frame:focus-visible { outline: 3px solid #d49332; outline-offset: 2px; }
  dialog { width: min(96vw, 1500px); height: min(92vh, 1000px); max-width: 96vw; padding: 0; border: 1px solid #c4d5d5; border-radius: .65rem; background: #fff; }
  dialog[open] { display: grid; grid-template-rows: auto minmax(0, 1fr); }
  dialog::backdrop { background: #0e1f25ad; }
  .toolbar { justify-content: space-between; padding: .55rem .75rem; border-bottom: 1px solid #dbe4e5; }
  .toolbar h2 { margin: 0; font-size: 1rem; }
  .toolbar button { background: #fff; color: #1c5352; }
  .toolbar a { color: #1c5352; }
  .image-frame { overflow: auto; background: #e6eded; }
  .image-frame img { display: block; width: auto; height: auto; max-width: none; }
  .image-frame.fit img { max-width: 100%; margin-inline: auto; }
</style>
<main>
  <h1>${escape(title)}</h1>
  ${rows ? `<ul>${rows}</ul>` : '<p>暂无运行截图。</p>'}
</main>
<dialog id="preview" aria-labelledby="preview-title">
  <div class="toolbar">
    <div><h2 id="preview-title"></h2><small id="preview-size"></small></div>
    <div class="controls">
      <button type="button" id="toggle-size">原始尺寸</button>
      <a id="open-png" target="_blank" rel="noopener">打开 PNG</a>
      <form method="dialog"><button>关闭</button></form>
    </div>
  </div>
  <div id="image-frame" class="image-frame fit" tabindex="0" aria-label="高清图，可滚动查看">
    <img id="preview-image" alt="">
  </div>
</dialog>
<script>
  const dialog = document.querySelector('#preview');
  const frame = document.querySelector('#image-frame');
  const image = document.querySelector('#preview-image');
  const open = document.querySelector('#open-png');
  const size = document.querySelector('#toggle-size');
  let opener;
  document.querySelector('main').addEventListener('click', (event) => {
    const button = event.target.closest('button[data-preview]');
    if (!button) return;
    if (!dialog.showModal) {
      location.href = button.dataset.preview;
      return;
    }
    opener = button;
    document.querySelector('#preview-title').textContent = button.dataset.title;
    document.querySelector('#preview-size').textContent = button.dataset.size;
    image.alt = button.dataset.title;
    image.src = button.dataset.preview;
    open.href = button.dataset.preview;
    frame.classList.add('fit');
    size.textContent = '原始尺寸';
    dialog.showModal();
    frame.scrollTo(0, 0);
    frame.focus({ preventScroll: true });
  });
  size.addEventListener('click', () => {
    const fit = frame.classList.toggle('fit');
    size.textContent = fit ? '原始尺寸' : '适应宽度';
    frame.scrollTo(0, 0);
  });
  dialog.addEventListener('close', () => opener?.focus());
</script>
</html>
`;
}
