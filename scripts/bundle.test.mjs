// Guards what ships inside the app: the built frontend must load everything
// from itself. Run after `npm run build` (npm test does this).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const dist = path.resolve(import.meta.dirname, '..', 'dist');

async function files(dir) {
  const found = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...await files(full));
    else found.push(full);
  }
  return found;
}

test('the bundle contains no code that loads libraries from a CDN', async () => {
  const sources = (await files(dist)).filter(file => /\.(js|css|html)$/.test(file));
  assert.ok(sources.length > 10, 'expected a built frontend in dist/');
  for (const file of sources) {
    const text = await readFile(file, 'utf8');
    for (const host of ['cdn.jsdelivr.net', 'unpkg.com', 'cdnjs.cloudflare.com', 'esm.sh']) {
      assert.ok(!text.includes(host), `${path.relative(dist, file)} references ${host}`);
    }
  }
});

test('the page loads scripts and styles only from its own assets, under a strict policy', async () => {
  const html = await readFile(path.join(dist, 'index.html'), 'utf8');
  const policy = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1] ?? '';
  assert.match(policy, /default-src 'none'/);
  assert.match(policy, /script-src 'self'(;|$)/);
  assert.match(policy, /connect-src ipc: http:\/\/ipc\.localhost(;|$)/);
  const references = [...html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="([^"]+)"/g)].map(match => match[1]);
  assert.ok(references.length >= 2);
  for (const url of references) assert.match(url, /^\.\/(assets\/|style\.css$)/, `unexpected reference ${url}`);
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/, 'inline scripts are not allowed');
});

test('math fonts ship as local WOFF2 files that the content security policy allows', async () => {
  const all = await files(dist);
  const fonts = all.filter(file => /\.(woff2?|ttf|otf|eot)$/.test(file));
  assert.equal(fonts.length, 20, 'KaTeX uses twenty font files');
  assert.ok(fonts.every(file => file.endsWith('.woff2')), 'only WOFF2 is packaged');
  for (const file of all.filter(name => name.endsWith('.css'))) {
    const css = await readFile(file, 'utf8');
    assert.ok(!/url\(\s*["']?data:(?:font|application\/font|application\/x-font)/i.test(css), `${path.relative(dist, file)} embeds a font the policy would block`);
    for (const [, url] of css.matchAll(/url\(\s*["']?([^"')]+\.woff2)/g)) assert.match(url, /^\.\/[\w.-]+$/, `font reference ${url} is not a local asset`);
  }
});
