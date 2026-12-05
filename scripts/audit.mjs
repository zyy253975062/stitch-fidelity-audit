import { createHash } from 'node:crypto';
import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { platform, release } from 'node:os';
import { basename, dirname, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { assertBoundScreen, createRunDirectory, parseStitchLink } from './core.mjs';
import { candidateUrl, capture, compareScreenshot, imageType } from './render.mjs';
import { renderReport } from './report.mjs';
import { renderReview, reviewEntries } from './review.mjs';

const require = createRequire(import.meta.url);
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const usage = 'node scripts/audit.mjs <Stitch 屏幕 URL> [--job 作业.json] [--out 新目录] [--describe]';
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const now = () => new Date().toISOString();
const readJson = async (path) => JSON.parse(await readFile(path, 'utf8'));
const positive = (value) => Number.isInteger(value) && value > 0;
const assessmentLink = ({ projectId, screenId }) => `https://stitch.google.com/preview/${projectId}?node-id=${screenId}`;

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    job: { type: 'string' }, out: { type: 'string' }, describe: { type: 'boolean' }, help: { type: 'boolean' },
  } });
  if (values.help) return console.log(usage);
  if (positionals.length !== 1) throw new Error(usage);
  const parsed = parseStitchLink(positionals[0]);
  if (values.describe) {
    const projectResource = `projects/${parsed.projectId}`;
    const screenResource = parsed.screenId ? `${projectResource}/screens/${parsed.screenId}` : null;
    return console.log(JSON.stringify({ ...parsed, projectResource, screenResource }, null, 2));
  }
  if (!values.job && !parsed.screenId) throw new Error('项目链接没有指定屏幕。请提供 Stitch 屏幕预览链接，或通过 --job 指定已确认的屏幕。');
  const jobPath = values.job ? resolve(values.job) : resolve(root, 'jobs', parsed.projectId, `${parsed.screenId}.json`);
  const job = await readJson(jobPath).catch((error) => {
    if (error.code === 'ENOENT') throw new Error('还没有这张屏幕的取证清单。请用 Codex 工作区技能先从 Stitch MCP 取得原件，再运行验收。');
    throw error;
  });
  const ids = assertBoundScreen(parsed, job);
  if (job.schemaVersion !== 1 || !job.title || !job.version || !job.source?.html || !positive(job.viewport?.width) || !positive(job.viewport?.height)) {
    throw new Error('任务清单需要版本、标题、原始 HTML 和已指定的视口。请检查 references/job.md。');
  }
  const referenceDpr = job.reference?.dpr ?? 1;
  const proofDpr = job.proofDpr ?? 3;
  const tolerance = job.tolerance ?? 8;
  if (![referenceDpr, proofDpr].every((n) => Number.isFinite(n) && n > 0 && n <= 4) || !Number.isInteger(tolerance) || tolerance < 0 || tolerance > 255) {
    throw new Error('DPR 必须大于 0 且不超过 4，像素容差须为 0 至 255 的整数。');
  }
  if (job.reference && !['stitch-export', 'stitch-live'].includes(job.reference.kind)) throw new Error('参考图必须标明是 Stitch 截图文件或在线预览抓图。');
  const directory = dirname(jobPath);
  const sourcePath = resolve(directory, job.source.html);
  const html = await readFile(sourcePath);
  const sourceHash = sha256(html);
  if (job.source.sha256 && sourceHash !== job.source.sha256) throw new Error('原始 HTML 散列不符，需重新核对 Stitch 版本。');
  if (!/<html\b/i.test(html.subarray(0, 8000).toString('utf8'))) throw new Error('原始文件不是已识别的 HTML 文档。');
  const out = resolve(values.out ?? `runs/${ids.projectId}-${ids.screenId}-${now().replace(/[:.]/g, '-')}`);
  const references = {};
  for (const region of ['first', 'full']) {
    if (!job.reference?.[region]) continue;
    const path = resolve(directory, job.reference[region]);
    const bytes = await readFile(path);
    const kind = imageType(bytes);
    references[region] = { path, kind, sha256: sha256(bytes), file: `stitch-reference-${region}.${kind === 'jpeg' ? 'jpg' : 'png'}` };
  }
  const { chromium } = require('playwright-core');
  const playwright = require('playwright-core/package.json').version;
  await createRunDirectory(out);
  await copyFile(sourcePath, resolve(out, 'stitch-source-original.html'));
  for (const reference of Object.values(references)) await copyFile(reference.path, resolve(out, reference.file));
  const runJobPath = resolve(out, 'job.json');
  const portableJob = { ...job, source: { ...job.source, html: relative(out, sourcePath), sha256: sourceHash } };
  if (job.reference) portableJob.reference = { ...job.reference, first: references.first?.file, full: references.full?.file };
  if (job.implementation && !/^https?:\/\//i.test(job.implementation)) {
    portableJob.implementation = relative(out, resolve(directory, job.implementation));
  }
  await writeFile(runJobPath, `${JSON.stringify(portableJob, null, 2)}\n`);

  const link = assessmentLink(ids);
  const result = {
    schemaVersion: 1, createdAt: now(), baselineSaved: false, job: portableJob, link,
    source: { file: 'stitch-source-original.html', sha256: sourceHash },
    references: Object.fromEntries(Object.entries(references).map(([key, { file, kind, sha256 }]) => [key, { file, kind, sha256 }])),
    referenceDpr, proofDpr, tolerance,
    command: `node scripts/audit.mjs '${link}' --job '${relative(root, runJobPath).replaceAll("'", "'\\''")}'`,
    environment: { platform: platform(), release: release(), playwright },
  };

  let browser;
  try {
    browser = await chromium.launch({ channel: 'chrome', chromiumSandbox: true });
    result.environment.browser = browser.version();
    const comparison = Object.fromEntries(Object.entries(references).map(([key, value]) => [key, value.kind]));
    const run = async (url, name) => {
      try {
        const stage = await capture(browser, { url, viewport: job.viewport, referenceDpr, proofDpr, rules: job.checks ?? {}, out, name, comparison });
        stage.differences = {};
        for (const [region, reference] of Object.entries(references)) {
          try {
            stage.differences[region] = await compareScreenshot(browser, resolve(out, reference.file), resolve(out, stage.screenshots[`${region}Compare`]), resolve(out, `${name}-${region}-diff.png`), tolerance);
          } catch (error) {
            stage.differences[region] = { error: error.message };
          }
        }
        return stage;
      } catch (error) {
        return { error: error.message.split('\n')[0] };
      }
    };
    result.sourceRun = await run(pathToFileURL(sourcePath).href, 'source-run');
    if (!result.sourceRun.error && job.implementation) result.implementation = await run(candidateUrl(job.implementation, directory), 'implementation-run');
  } catch (error) {
    result.sourceRun = { error: error.message.split('\n')[0] };
  } finally {
    await browser?.close();
  }
  const stages = [result.sourceRun, result.implementation].filter(Boolean);
  result.runHasFailures = stages.some((stage) => stage.error || stage.checks.some((check) => !check.pass)
    || Object.values(stage.differences).some((diff) => diff.error));
  await writeFile(resolve(out, 'results.json'), `${JSON.stringify(result, null, 2)}\n`);
  const report = resolve(out, 'report.md');
  await writeFile(report, renderReport(result));
  await writeFile(resolve(out, 'review.html'), renderReview(`${job.title} · 高清复核`, reviewEntries(result)));
  console.log(report);
  if (result.runHasFailures) process.exitCode = 2;
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
