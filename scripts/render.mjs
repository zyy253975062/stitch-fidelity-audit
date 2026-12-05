import { readFile, writeFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { comparePixels } from './core.mjs';

export function imageType(bytes) {
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'png';
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'jpeg';
  throw new Error('参考文件不是 PNG 或 JPEG。请核对是否下载到了登录页或包装页面。');
}

export function assertPngProof(bytes, viewport, dpr) {
  if (imageType(bytes) !== 'png' || bytes.length < 24 || bytes.toString('ascii', 12, 16) !== 'IHDR') {
    throw new Error('运行截图缺少有效 PNG 的尺寸信息。');
  }
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  const expectedWidth = Math.round(viewport.width * dpr);
  const expectedHeight = Math.round(viewport.height * dpr);
  if (width !== expectedWidth || height !== expectedHeight) {
    throw new Error(`运行截图实际为 ${width} × ${height}，与 DPR ${dpr} 的预期 ${expectedWidth} × ${expectedHeight} 不同。`);
  }
  return { width, height };
}

function listedUrl(raw) {
  const url = new URL(raw);
  return url.protocol === 'file:' ? url.pathname.split('/').at(-1) : `${url.hostname}${url.pathname.slice(0, 98)}`;
}

export async function capture(browser, { url, viewport, referenceDpr, proofDpr, rules, out, name, comparison }) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: referenceDpr, reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    const problems = [];
    const resources = new Set();
    page.on('requestfailed', (request) => problems.push(`${listedUrl(request.url())} ${request.failure()?.errorText}`));
    page.on('pageerror', (error) => problems.push(error.message.split('\n')[0]));
    page.on('response', (response) => {
      if (!response.url().startsWith('https:') && !response.url().startsWith('http:')) return;
      const host = new URL(response.url()).hostname;
      resources.add(host);
      if (response.status() >= 400) problems.push(`${listedUrl(response.url())} HTTP ${response.status()}`);
    });
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    const observed = await page.evaluate(async (rules) => {
      const normalize = (text) => text.replace(/\s+/g, ' ').trim();
      const visible = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
      const elements = (selector) => [...document.querySelectorAll(selector)].filter(visible);
      const imgs = [...document.images];
      let timeout;
      const assetsSettled = await Promise.race([
        Promise.allSettled(imgs.map((image) => image.decode())).then(() => document.fonts.ready).then(() => true),
        new Promise((ok) => { timeout = setTimeout(() => ok(false), 45000); }),
      ]);
      clearTimeout(timeout);
      const actualFonts = [...new Set([...document.fonts].filter((font) => font.status === 'loaded').map((font) => font.family.replace(/^['"]|['"]$/g, '')))];
      const pageHeight = document.documentElement.scrollHeight;
      const scrollWidth = document.documentElement.scrollWidth;
      const checks = [
        { label: '字体与图片达到就绪状态', pass: assetsSettled, actual: document.fonts.status },
        { label: '页面无横向溢出', pass: scrollWidth <= innerWidth, actual: `${scrollWidth} / ${innerWidth} CSS px` },
        { label: '已声明的图片全部就绪', pass: imgs.every((img) => img.complete && img.naturalWidth > 0), actual: `${imgs.filter((img) => img.complete && img.naturalWidth > 0).length} / ${imgs.length}` },
      ];
      if (rules.scrollRequired) checks.push({ label: '内容可纵向滚动', pass: pageHeight > innerHeight, actual: `${pageHeight} CSS px` });
      for (const font of (rules.fonts ?? [])) checks.push({ label: `字体 ${font}`, pass: actualFonts.includes(font), actual: actualFonts.includes(font) ? '已加载' : '未检测到已加载字形文件' });
      for (const rule of (rules.counts ?? [])) {
        const actual = elements(rule.selector).length;
        checks.push({ label: rule.label, pass: actual === rule.expected, actual: `${actual} / ${rule.expected}` });
      }
      for (const rule of (rules.text ?? [])) {
        const values = elements(rule.selector).map((el) => normalize(el.innerText || el.getAttribute('aria-label') || ''));
        checks.push({ label: rule.label, pass: values.some((value) => value.includes(rule.contains)), actual: values.length ? (values.some((value) => value.includes(rule.contains)) ? rule.contains : '文案不符') : '区域缺失' });
      }
      for (const rule of (rules.orders ?? [])) {
        const actual = elements(rule.selector).map((el) => normalize(el.innerText));
        checks.push({ label: rule.label, pass: JSON.stringify(actual) === JSON.stringify(rule.expected), actual: actual.join(' → ') });
      }
      for (const rule of (rules.css ?? [])) {
        const el = elements(rule.selector)[0];
        const actual = el ? getComputedStyle(el).getPropertyValue(rule.property).trim() : '';
        checks.push({ label: rule.label, pass: actual === rule.expected, actual: actual || '区域缺失或样式为空' });
      }
      for (const rule of (rules.bottomActions ?? [])) {
        scrollTo({ top: pageHeight, behavior: 'instant' });
        await new Promise(requestAnimationFrame);
        const el = elements(rule.selector)[0];
        const box = el?.getBoundingClientRect();
        const inside = box && box.top >= 0 && box.bottom <= innerHeight && box.left >= 0 && box.right <= innerWidth;
        const hit = inside && el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
        const label = el ? normalize(el.innerText) : '';
        checks.push({ label: `${rule.label}可到达且无遮挡`, pass: Boolean(hit && label.includes(rule.text)), actual: hit ? label : '未到达、缺失或被遮挡' });
      }
      scrollTo({ top: 0, behavior: 'instant' });
      await new Promise(requestAnimationFrame);
      return {
        title: document.title, width: innerWidth, height: innerHeight, pageHeight, actualFonts, checks,
        images: imgs.map((img) => ({ alt: img.alt, width: img.naturalWidth, height: img.naturalHeight })),
      };
    }, rules);
    const screenshots = {};
    for (const [region, fullPage] of [['first', false], ['full', true]]) {
      const refType = comparison[region];
      if (!refType) continue;
      const file = `${name}-${region}-compare.${refType === 'jpeg' ? 'jpg' : 'png'}`;
      await page.screenshot({ path: resolve(out, file), fullPage, animations: 'disabled', type: refType, ...(refType === 'jpeg' ? { quality: 80 } : {}) });
      screenshots[`${region}Compare`] = file;
    }
    const proofSizes = {};
    const proofContext = proofDpr === referenceDpr ? context : await browser.newContext({ viewport, deviceScaleFactor: proofDpr, reducedMotion: 'reduce' });
    try {
      const proofPage = proofContext === context ? page : await proofContext.newPage();
      if (proofPage !== page) {
        await proofPage.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
        const assetsReady = await proofPage.evaluate(async () => {
          let timer;
          try {
            return await Promise.race([
              Promise.all([...document.images].map((img) => img.decode())).then(() => document.fonts.ready).then(() => true),
              new Promise((ok) => { timer = setTimeout(() => ok(false), 45000); }),
            ]);
          } finally {
            clearTimeout(timer);
          }
        });
        if (!assetsReady) throw new Error('高分辨率运行截图的素材等待超时。');
      }
      const proofHeight = await proofPage.evaluate(() => document.documentElement.scrollHeight);
      for (const [region, fullPage] of [['first', false], ['full', true]]) {
        const file = `${name}-${region}.png`;
        const bytes = await proofPage.screenshot({ fullPage, animations: 'disabled', type: 'png', scale: 'device' });
        proofSizes[region] = assertPngProof(bytes, { width: viewport.width, height: fullPage ? proofHeight : viewport.height }, proofDpr);
        await writeFile(resolve(out, file), bytes);
        screenshots[region] = file;
      }
    } finally {
      if (proofContext !== context) await proofContext.close();
    }
    return { ...observed, screenshots, proofSizes, problems: [...new Set(problems)], hosts: [...resources] };
  } finally {
    await context.close();
  }
}

export async function compareScreenshot(browser, reference, actual, destination, tolerance) {
  const page = await browser.newPage();
  try {
    const decode = async (path) => {
      const bytes = await readFile(path);
      const url = `data:image/${imageType(bytes)};base64,${bytes.toString('base64')}`;
      const { width, height, encoded } = await page.evaluate(async (src) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const { naturalWidth: width, naturalHeight: height } = img;
        if (width * height > 15_000_000) throw new Error('像素比较图过大，请用同一比例分段验收。');
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d', { alpha: false });
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, width, height).data;
        const encoded = await new Promise((ok, fail) => {
          const reader = new FileReader();
          reader.onload = () => ok(reader.result.split(',')[1]);
          reader.onerror = fail;
          reader.readAsDataURL(new Blob([data]));
        });
        return { width, height, encoded };
      }, url);
      return { width, height, data: Buffer.from(encoded, 'base64') };
    };
    const ref = await decode(reference);
    const actualImage = await decode(actual);
    const { diff, ...score } = comparePixels(ref, actualImage, tolerance);
    const encoded = await page.evaluate(({ width, height, payload }) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const bytes = Uint8ClampedArray.from(atob(payload), (c) => c.charCodeAt(0));
      canvas.getContext('2d').putImageData(new ImageData(bytes, width, height), 0, 0);
      return canvas.toDataURL('image/png').split(',')[1];
    }, { width: score.width, height: score.height, payload: Buffer.from(diff).toString('base64') });
    await writeFile(destination, Buffer.from(encoded, 'base64'));
    return { ...score, referenceHeight: ref.height, actualHeight: actualImage.height, file: basename(destination) };
  } finally {
    await page.close();
  }
}

export function candidateUrl(path, base) {
  if (/^https?:\/\//i.test(path)) return new URL(path).href;
  return pathToFileURL(resolve(base, path)).href;
}
