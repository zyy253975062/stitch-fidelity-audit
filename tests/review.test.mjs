import test from 'node:test';
import assert from 'node:assert/strict';
import { renderReport } from '../scripts/report.mjs';

const review = await import('../scripts/review.mjs').catch((error) => {
  if (error.code === 'ERR_MODULE_NOT_FOUND') return {};
  throw error;
});

const sourceRun = {
  checks: [], actualFonts: [], hosts: [],
  screenshots: { first: 'source-run-first.png', firstCompare: 'source-run-first-compare.jpg' },
  proofSizes: { first: { width: 1170, height: 2652 } },
  differences: { first: { width: 390, height: 884, matchPercent: 92.7, file: 'source-run-first-diff.png' } },
};
const result = {
  job: { title: '演示后台', projectId: '123', screenId: 'node_456', source: {}, viewport: { width: 390, height: 884 } },
  environment: {}, source: { file: 'original.html', sha256: 'demo' }, references: {}, sourceRun,
};

test('puts the full-resolution run image link in the same Markdown score cell', () => {
  const text = renderReport(result);
  assert.match(text, /92\.70%[^\n]+\[查看高清图\]\(source-run-first\.png\)/);
  assert.doesNotMatch(text, /\[查看高清图\]\(source-run-first-compare\.jpg\)/);
  assert.match(text, /\[打开高清复核页\]\(review\.html\)/);
});

test('renders each score next to a preview button for the matching 3x screenshot', () => {
  assert.equal(typeof review.reviewEntries, 'function');
  const entries = review.reviewEntries(result);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].file, 'source-run-first.png');
  const html = review.renderReview('演示 <后台>', entries);
  assert.match(html, /演示 &lt;后台&gt;/);
  assert.match(html, /92\.70%<\/strong>\s*<button[^>]+data-preview="source-run-first\.png"[^>]*>查看高清图<\/button>/);
  assert.match(html, /<dialog\b/);
});

test('starts the viewer in fit-width mode with an original-size toggle', () => {
  const html = review.renderReview('演示后台', review.reviewEntries(result));
  assert.match(html, /id="toggle-size">原始尺寸<\/button>/);
  assert.match(html, /id="image-frame" class="image-frame fit"/);
});
