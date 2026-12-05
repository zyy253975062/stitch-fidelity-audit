const cell = (value) => String(value ?? '未验证').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
const link = (label, path) => path ? `[${label}](${path})` : `${label}未取得`;

export function renderReport(result) {
  const job = result.job;
  const review = [result.sourceRun, result.implementation].some((stage) => stage?.screenshots?.first || stage?.screenshots?.full);
  const lines = [
    `# ${job.title} · Stitch 验收报告`, '',
    `本次执行了${result.implementation ? '原始导出及指定实现' : '原始导出'}的独立运行验收。视觉截图和差异属于待审证据，基准待用户确认。`, '',
    ...(review ? ['[打开高清复核页](review.html)', ''] : []),
    '## 来源与环境', '',
    `- 项目 \`${job.projectId}\`，屏幕 \`${job.screenId}\`。[Stitch 链接](${result.link})`,
    `- 版本与设计状态为 ${job.version}。源文件获取时间为 ${job.source.capturedAt ?? '未提供'}。`,
    `- Stitch 设计框为 ${job.designSize ? `${job.designSize.width} × ${job.designSize.height}` : '未提供'}。目标路由为 ${job.route ?? '待指定'}。`,
    `- 测试视口为 ${job.viewport.width} × ${job.viewport.height} CSS 像素，视觉对照 DPR 为 ${result.referenceDpr}，本地运行图以 DPR ${result.proofDpr} 直接输出无损 PNG。`,
    `- 运行环境为 ${result.environment.platform} ${result.environment.release}、Chromium ${result.environment.browser}、Playwright ${result.environment.playwright}。`,
    `- 对照图来源为 ${job.reference?.kind === 'stitch-export' ? 'Stitch 原始截图文件' : job.reference?.kind === 'stitch-live' ? 'Stitch 当前独立预览抓图' : '未提供'}。${job.reference?.note ?? ''}`,
    `- [原始 HTML](${result.source.file}) 的 SHA-256 为 \`${result.source.sha256}\`。`, '',
    '## 图像证据', '',
    '| 对象 | 首屏 | 全页 |', '| --- | --- | --- |',
    `| Stitch 对照图 | ${link('首屏', result.references.first?.file)} | ${link('全页', result.references.full?.file)} |`,
  ];
  for (const [key, label] of [['sourceRun', '原始导出运行图'], ['implementation', '指定实现运行图']]) {
    const stage = result[key];
    if (!stage) continue;
    const size = (region) => stage.proofSizes?.[region] ? `（${stage.proofSizes[region].width} × ${stage.proofSizes[region].height}）` : '';
    lines.push(`| ${label} | ${link('首屏', stage.screenshots?.first)}${size('first')} | ${link('全页', stage.screenshots?.full)}${size('full')} |`);
    lines.push(`| ${label}差异 | ${link('首屏', stage.differences?.first?.file)} | ${link('全页', stage.differences?.full?.file)} |`);
  }
  lines.push('', `像素比较以左上角对齐。每通道 RGB 差值不超过 ${result.tolerance} 视为一致，缺少或多出的行计为差异。差异图以红色标出超容差像素，橙色标出额外或缺失行。`, '');
  for (const [key, label] of [['sourceRun', '原始导出'], ['implementation', '指定实现']]) {
    const stage = result[key];
    if (!stage) continue;
    lines.push(`### ${label}逐项验收`, '');
    if (stage.error) {
      lines.push(`运行失败，错误为 ${stage.error}。`, '');
      continue;
    }
    lines.push('| 检查项 | 状态 | 实测 |', '| --- | --- | --- |');
    for (const check of stage.checks) {
      lines.push(`| ${cell(check.label)} | ${check.pass ? '通过' : '未通过'} | ${cell(check.actual)} |`);
    }
    for (const [region, title] of [['first', '首屏'], ['full', '全页']]) {
      const diff = stage.differences?.[region];
      const image = stage.screenshots?.[region];
      const score = diff?.matchPercent !== undefined ? `${diff.matchPercent.toFixed(2)}%，比较图 ${diff.width} × ${diff.height} px` : diff?.error || '缺少同尺寸对照图';
      lines.push(`| ${title}像素一致率 | ${diff?.matchPercent !== undefined ? '已测量' : '未验证'} | ${cell(score)}${image ? ` · ${link('查看高清图', image)}` : ''} |`);
    }
    lines.push('', `已加载字体为 ${stage.actualFonts.join('、') || '未检测到网页字体文件'}。可观测的资源来源为 ${stage.hosts.join('、') || '本地文件'}。`, '');
  }
  lines.push('## 差异与待确认项', '',
    `- **导出缺口**　${(job.notes?.export ?? []).join(' ') || '可用性详见图像证据。'}`,
    `- **素材问题**　${[...(job.notes?.assets ?? []), ...(result.sourceRun?.problems ?? []), ...(result.implementation?.problems ?? [])].join(' ') || '本次运行未记录加载失败。'}`,
    `- **迁移差异**　${result.implementation ? '对照差异与失败项见指定实现验收。' : '本次仅运行原始导出，应用实现、实现差异和真实业务行为未验证。'}`,
    `- **待确认**　${(job.notes?.pending ?? []).join(' ') || '未提供的断点或状态仍待确认。'} 本次基准保存状态为待用户确认。`, '',
    '## 复跑', '',
    '```sh', 'npm ci', result.command, '```', '', '[逐项记录 JSON](results.json)', '');
  return lines.join('\n');
}
