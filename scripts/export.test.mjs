import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { exportDocument, mountPrintDocument } from '../desktop/export.mjs';
const preview = html => new JSDOM(`<body><header>App</header><article id="preview">${html}</article></body>`).window.document.querySelector('article');

test('standalone export keeps draft content, anchors, alignment and embedded resources', () => {
  const p = preview('<h1 id="preview-heading-title" data-anchor="title">A &amp; B</h1><a href="#preview-heading-title">jump</a><table><tr><td align="right">42</td></tr></table><img alt="local" src="data:image/png;base64,aA=="><figure class="mermaid-diagram" data-state="ready"><img alt="diagram" src="data:image/svg+xml;base64,aA=="></figure>');
  const result = exportDocument(p), d = new JSDOM(result.html).window.document;
  assert.equal(d.title, 'A & B');
  assert.equal(d.querySelector('h1').id, 'title');
  assert.equal(d.querySelector('a').getAttribute('href'), '#title');
  assert.equal(d.querySelector('td').getAttribute('align'), 'right');
  assert.equal(d.querySelectorAll('img').length, 2);
  assert.equal(d.querySelector('[data-anchor],[data-state],script,header'), null);
  assert.equal(p.querySelector('h1').id, 'preview-heading-title');
  assert.equal(result.warnings, 0);
  assert.ok(d.querySelector('meta[http-equiv]').content.includes("default-src 'none'"));
});
test('export snapshots current checkbox state and removes interactive bindings', () => {
  const p = preview('<input type="checkbox" data-preview-task="1" checked><input type="checkbox">');
  p.querySelector('input').checked = false;
  p.querySelectorAll('input')[1].checked = true;
  const d = new JSDOM(exportDocument(p).html).window.document;
  assert.deepEqual([...d.querySelectorAll('input')].map(i => [i.checked,i.disabled]), [[false,true],[true,true]]);
  assert.equal(d.querySelector('[data-preview-task]'), null);
});
test('export refuses unfinished and external images, counts missing content', () => {
  assert.throws(() => exportDocument(preview('<figure class="mermaid-diagram" data-state="loading"></figure>')), /finish rendering/);
  for (const src of ['https://example.com/image.png','asset.png','data:text/html;base64,aA==']) assert.throws(() => exportDocument(preview(`<img src="${src}">`)), /offline export/);
  assert.equal(exportDocument(preview('<span class="image-note">missing</span><pre class="diagram-error">invalid</pre>')).warnings, 2);
});
test('blank export omits editor empty state and print mount cleans up', () => {
  const p = preview('<div class="empty">App hint</div>'), result = exportDocument(p);
  assert.equal(result.title, 'Untitled');
  assert.equal(result.article.textContent, '');
  const cleanup = mountPrintDocument(p.ownerDocument,result.article);
  assert.ok(p.ownerDocument.getElementById('export-output'));
  cleanup();
  assert.equal(p.ownerDocument.getElementById('export-output'), null);
});
test('PDF preparation uses document heading as metadata title and restores app title', () => {
  const p = preview('<h1>Export title</h1>');
  p.ownerDocument.title = 'MarkEdit';
  const cleanup = mountPrintDocument(p.ownerDocument, exportDocument(p).article);
  assert.equal(p.ownerDocument.title, 'Export title');
  cleanup();
  assert.equal(p.ownerDocument.title, 'MarkEdit');
});

// A drawn formula as KaTeX emits it: MathML for screen readers plus the visual spans.
const formula = tex => `<span class="math math-inline"><span class="katex"><span class="katex-mathml"><math xmlns="http://www.w3.org/1998/Math/MathML"><semantics><mrow><mi>β</mi></mrow><annotation encoding="application/x-tex">${tex}</annotation></semantics></math></span><span class="katex-html" aria-hidden="true"><span class="base"><span class="mord mathnormal" style="margin-right:0.05278em;">β</span></span></span></span></span>`;

test('exports with math embed their styles and fonts, and titles read the formula source', async () => {
  const { plainText } = await import('../desktop/export.mjs');
  const p = preview(`<h1>Estimating ${formula('\\beta')}</h1><p>Effect ${formula('\\beta')} of $5 million.</p><span class="math math-inline math-error" title="bad">$\\frac{$</span>`);
  assert.equal(plainText(p.querySelector('h1')), 'Estimating \\beta');
  assert.throws(() => exportDocument(p), /Math styles are not ready/);
  const css = '@font-face{font-family:KaTeX_Main;src:url(data:font/woff2;base64,AAAA) format("woff2")}.katex{font:normal 1.21em KaTeX_Main}';
  const result = exportDocument(p, { mathCss: css }), d = new JSDOM(result.html).window.document;
  assert.equal(result.title, 'Estimating \\beta');
  assert.equal(d.title, 'Estimating \\beta');
  assert.equal(result.warnings, 1, 'a formula that could not be drawn is counted');
  assert.match(d.querySelector('meta[http-equiv]').content, /^default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline';/);
  assert.ok(d.querySelector('style').textContent.endsWith(css));
  assert.equal(d.querySelectorAll('.katex').length, 2);
  assert.equal(d.querySelector('.katex-html .mord').getAttribute('style'), 'margin-right:0.05278em;', 'formula layout styles are kept');
  assert.equal(d.querySelector('script'), null);
  // Documents without math are unchanged: no font permission and no math styles.
  const plain = exportDocument(preview('<h1>Plain</h1><p>Costs $5.</p>'), { mathCss: css });
  assert.doesNotMatch(plain.html, /font-src|KaTeX_Main/);
});

test('math styles embed every font they name and drop legacy formats', async () => {
  const { embedFonts } = await import('../desktop/math-fonts.mjs');
  const css = '@font-face{font-family:KaTeX_AMS;src:url(fonts/KaTeX_AMS-Regular.woff2) format("woff2"),url(fonts/KaTeX_AMS-Regular.woff) format("woff"),url(fonts/KaTeX_AMS-Regular.ttf) format("truetype")}.katex{color:inherit}';
  const out = embedFonts(css, new Map([['KaTeX_AMS-Regular.woff2', 'data:font/woff2;base64,QUJD']]));
  assert.equal(out, '@font-face{font-family:KaTeX_AMS;src:url(data:font/woff2;base64,QUJD) format("woff2")}.katex{color:inherit}');
  assert.throws(() => embedFonts(css, new Map()), /KaTeX_AMS-Regular\.woff2 is missing/);
});
