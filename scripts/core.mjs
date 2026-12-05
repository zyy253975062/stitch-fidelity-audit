import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

const screenPattern = /^[\w-]+$/;
const stitchOrigins = new Set(['https://stitch.google.com', 'https://stitch.withgoogle.com']);

export function parseStitchLink(input) {
  const url = new URL(input);
  if (!stitchOrigins.has(url.origin) || url.username || url.password) {
    throw new Error('需要来自 Stitch 的 HTTPS 项目或独立预览链接。');
  }
  const route = url.pathname.match(/^\/(projects|preview)\/(\d+)(?:\/screens\/([\w-]+))?\/?$/);
  if (!route) throw new Error('链接格式无法识别，请从 Stitch 复制项目链接或屏幕预览链接。');
  const queryId = url.searchParams.get('node-id');
  const screenId = route[3] ?? queryId;
  if ((screenId !== null && !screenPattern.test(screenId)) || (route[3] && queryId !== null && queryId !== route[3])) {
    throw new Error('链接中的屏幕 ID 无效或相互冲突。');
  }
  return { projectId: route[2], screenId };
}

export function assertBoundScreen(link, job) {
  if (!job || link.projectId !== job.projectId) throw new Error('链接与验收任务的项目 ID 不一致。');
  if (!screenPattern.test(job.screenId ?? '') || (link.screenId && link.screenId !== job.screenId)) {
    throw new Error('请指定同一张屏幕，链接和任务清单的屏幕 ID 必须相符。');
  }
  return { projectId: job.projectId, screenId: job.screenId };
}

export async function createRunDirectory(path) {
  await mkdir(dirname(path), { recursive: true });
  try {
    await mkdir(path);
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error(`运行目录已存在，保留原文件。请用新目录运行。${path}`);
    throw error;
  }
}

export function comparePixels(reference, actual, tolerance = 8) {
  if (reference.width !== actual.width) throw new Error('对照图和运行图宽度不同。请核对视口、像素密度和截图范围。');
  const width = reference.width;
  const height = Math.max(reference.height, actual.height);
  const total = width * height;
  const shared = width * Math.min(reference.height, actual.height);
  const missingOrExtra = total - shared;
  const diff = new Uint8ClampedArray(total * 4);
  let changed = missingOrExtra;
  for (let index = 0; index < total; index++) {
    const p = index * 4;
    const delta = index < shared ? Math.max(
      Math.abs(reference.data[p] - actual.data[p]),
      Math.abs(reference.data[p + 1] - actual.data[p + 1]),
      Math.abs(reference.data[p + 2] - actual.data[p + 2]),
    ) : 256;
    if (delta > tolerance) {
      if (index < shared) changed++;
      diff[p] = 218;
      diff[p + 1] = index < shared ? 49 : 115;
      diff[p + 2] = index < shared ? 71 : 30;
    } else {
      const gray = Math.round(215 + (reference.data[p] + reference.data[p + 1] + reference.data[p + 2]) / 20);
      diff[p] = gray;
      diff[p + 1] = gray;
      diff[p + 2] = gray;
    }
    diff[p + 3] = 255;
  }
  return { width, height, total, changed, missingOrExtra, matchPercent: 100 * (total - changed) / total, diff };
}
