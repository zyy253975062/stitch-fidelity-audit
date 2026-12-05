import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const core = await import('../scripts/core.mjs');
const render = await import('../scripts/render.mjs');

const ids = { projectId: '123', screenId: 'node_456' };
const pixel = (...values) => ({ width: 1, height: values.length,
  data: Uint8ClampedArray.from(values.flatMap((value) => [value, value, value, 255])) });

test('accepts explicit screen URLs and identifies an ambiguous project-only URL', () => {
  assert.equal(typeof core.parseStitchLink, 'function');
  assert.deepEqual(core.parseStitchLink('https://stitch.google.com/preview/123?node-id=node_456&raw=1'), ids);
  assert.deepEqual(core.parseStitchLink('https://stitch.withgoogle.com/projects/123/screens/node_456'), ids);
  assert.deepEqual(core.parseStitchLink('https://stitch.google.com/projects/123'), { ...ids, screenId: null });
  assert.throws(() => core.parseStitchLink('https://stitch.google.com.example.com/preview/123?node-id=node_456'));
});

test('validates both project and screen identity before an audit', () => {
  assert.equal(typeof core.assertBoundScreen, 'function');
  assert.deepEqual(core.assertBoundScreen(ids, ids), ids);
  assert.throws(() => core.assertBoundScreen(ids, { ...ids, screenId: 'node_789' }), /屏幕/);
  assert.throws(() => core.assertBoundScreen({ ...ids, screenId: null }, { ...ids, screenId: null }), /屏幕/);
});

test('uses the RGB tolerance and counts an extra row as a difference', () => {
  assert.equal(typeof core.comparePixels, 'function');
  const result = core.comparePixels(pixel(90, 90), pixel(98, 99, 20), 8);
  assert.equal(result.total, 3);
  assert.equal(result.changed, 2);
  assert.equal(result.missingOrExtra, 1);
  assert.equal(result.diff.length, 12);
  assert.throws(() => core.comparePixels(pixel(90), { width: 2, height: 1, data: new Uint8ClampedArray(8) }, 8), /宽度/);
});

test('refuses to overwrite an existing directory and keeps its files intact', async () => {
  assert.equal(typeof core.createRunDirectory, 'function');
  const root = await mkdtemp(join(tmpdir(), 'stitch-audit-test-'));
  try {
    const dir = join(root, 'reviewed');
    await core.createRunDirectory(dir);
    await writeFile(join(dir, 'reference.png'), 'keep this');
    await assert.rejects(() => core.createRunDirectory(dir), /已存在/);
    assert.equal(await readFile(join(dir, 'reference.png'), 'utf8'), 'keep this');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('rejects a 1x PNG when the required proof is 3x', () => {
  assert.equal(typeof render.assertPngProof, 'function');
  const header = Buffer.from('89504e470d0a1a0a0000000d494844520000018600000374', 'hex');
  assert.throws(() => render.assertPngProof(header, { width: 390, height: 884 }, 3), /390 × 884/);
  header.writeUInt32BE(1170, 16);
  header.writeUInt32BE(2652, 20);
  assert.deepEqual(render.assertPngProof(header, { width: 390, height: 884 }, 3), { width: 1170, height: 2652 });
});
