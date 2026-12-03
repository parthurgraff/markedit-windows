import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
const dom = new JSDOM('');
globalThis.window = dom.window;
const { markdownPreview } = await import('../desktop/preview.mjs');
const { inlineMathAt, blockMathAt } = await import('../desktop/math.mjs');

const formulas = (source, options) => markdownPreview(source, options).math.map(item => item.tex);
const shown = source => markdownPreview(source).fragment.textContent.trim();

// What Pandoc 3.1.3 reports for each line (`pandoc -f markdown -t html --mathml`),
// recorded on 2026-12-03. The app uses Pandoc's rule, so this parser must agree with it.
const pandoc = [
  ['from $5 million to $7 million', []],
  ['the effect is $\\beta = 0.12$', ['\\beta = 0.12']],
  ['a $500 award raises $y$ by two points', ['y']],
  ['significant at the $0.05$ level', ['0.05']],
  ['To split $100 in half, we calculate $100/2$', ['100/2']],
  ['pays $500 (US$) each', ['500 (US']],
  ['range $5-$7 and $x$', ['x']],
  ['prices: 5$ and 7$', []],
  ['An apple costs $1, a mango $2.', []],
  ['escaped \\$5 and $x$', ['x']],
  ['cost $5k, where $k$ is thousand', ['k']],
  ['env $HOME/$USER path', ['HOME/']],
  ['a $ b $ c', []],
  ['multi $a$ and $b$ here', ['a', 'b']],
  ['$20,000 and $30,000', []],
  ['tight$x$tight and 3$x$4', ['x']],
];

test('inline math matches Pandoc on the recorded cases', () => {
  for (const [source, expected] of pandoc) {
    assert.deepEqual(formulas(source), expected, source);
    assert.deepEqual(formulas(source, { digitGuard: 'off' }), expected, source);
  }
});

test('ordinary dollar amounts stay money and keep every dollar sign', () => {
  for (const money of ['Costs rose from $5 million to $7 million.', 'Between $20,000 and $30,000 per pupil.', 'A $7,500 ESA and a $4,000 voucher.',
    'Spending of $12.5 billion (up from $9 billion).', '| Program | Cost |\n|---|---|\n| ESA | $7,500 |\n| Voucher | $4,000 |', 'From $5-$7 per day.', '$1 and $2 and $3.',
    'Tuition is $5,000; the voucher is $4,000.', 'US$5 million and US$7 million', 'A 10% cut saves $3 per $100.', '- $5 fee\n- $7 fee\n\n$9 total']) {
    const { math, fragment } = markdownPreview(money);
    assert.equal(math.length, 0, money);
    assert.equal((fragment.textContent.match(/\$/g) || []).length, (money.match(/\$/g) || []).length, `every dollar sign survives: ${money}`);
  }
  // The known exception under Pandoc's rule, and its fix.
  assert.deepEqual(formulas('pays $500 (US$) each'), ['500 (US']);
  assert.deepEqual(formulas('pays \\$500 (US$) each'), []);
});

test('the optional strict guard treats a dollar sign followed by a digit as money', () => {
  const formulas = source => markdownPreview(source, { digitGuard: 'strict' }).math.map(item => item.tex);
  const markdownPreviewStrict = source => markdownPreview(source, { digitGuard: 'strict' });
  for (const [source, expected] of pandoc) {
    // The guard may only remove formulas that begin with a digit; it never adds or alters one.
    assert.deepEqual(formulas(source), expected.filter(tex => !/^\d/.test(tex)), source);
  }
  for (const money of ['Costs rose from $5 million to $7 million.', 'Between $20,000 and $30,000 per pupil.', 'A $7,500 ESA and a $4,000 voucher.',
    'Spending of $12.5 billion (up from $9 billion).', '| Program | Cost |\n|---|---|\n| ESA | $7,500 |\n| Voucher | $4,000 |', 'pays $500 (US$) each', 'From $5-$7 per day.', '$1 and $2 and $3.']) {
    const { math, fragment } = markdownPreviewStrict(money);
    assert.equal(math.length, 0, money);
    assert.equal((fragment.textContent.match(/\$/g) || []).length, (money.match(/\$/g) || []).length, `every dollar sign survives: ${money}`);
  }
  assert.deepEqual(formulas('significant at the $0.05$ level, or $`0.05`$'), ['0.05']);
});

test('the smart guard lets digit-led formulas through only when they read as math', () => {
  const smart = source => formulas(source, { digitGuard: 'smart' });
  // Everything the strict guard protects stays money...
  for (const money of ['Costs rose from $5 million to $7 million.', 'pays $500 (US$) each', 'between $5 and 10$ apiece', 'a $50-per-pupil ($ per ADM) rate', '| ESA | $7,500 |\n|---|---|\n| Voucher | $4,000 |', 'From $5-$7 per day.', '$20,000 and $30,000']) {
    assert.deepEqual(smart(money), [], money);
  }
  // ...while formulas that start with a digit are drawn.
  assert.deepEqual(smart('an effect of $0.12\\sigma$ at the $0.05$ level'), ['0.12\\sigma', '0.05']);
  assert.deepEqual(smart('a $2 \\times 2$ table and a $95\\%$ interval'), ['2 \\times 2', '95\\%']);
  assert.deepEqual(smart('To split $100 in half, we calculate $100/2$'), ['100/2']);
  assert.deepEqual(smart('| ESA | $7,500 | $0.12\\sigma$ |\n|---|---|---|\n| Voucher | $4,000 | $0.08\\sigma$ |'), ['0.12\\sigma', '0.08\\sigma']);
  // On the recorded Pandoc cases it differs from Pandoc only where money would have been garbled.
  for (const [source, expected] of pandoc) assert.deepEqual(smart(source), expected.filter(tex => tex !== '500 (US'), source);
  assert.deepEqual(smart('so $2 + 2$ holds'), ['2 + 2']);
});

test('money and a formula can share a line', () => {
  assert.deepEqual(formulas('A $500 award raises $y$ by two points, or $\\Delta y / \\sigma$ in effect-size terms.'), ['y', '\\Delta y / \\sigma']);
  assert.match(shown('A $500 award raises $y$ by two points.'), /^A \$500 award raises \$y\$ by two points\.$/);
});

test('formulas may start with a digit, and the backtick form is always math', () => {
  assert.deepEqual(formulas('an effect of $0.12\\sigma$, significant at the $0.05$ level'), ['0.12\\sigma', '0.05']);
  assert.deepEqual(formulas('| ESA | $7,500 | $0.12\\sigma$ |\n|---|---|---|\n| Voucher | $4,000 | $0.08\\sigma$ |'), ['0.12\\sigma', '0.08\\sigma']);
  assert.deepEqual(formulas('significant at the $`0.05`$ level'), ['0.05']);
  assert.deepEqual(formulas('$`95\\%`$ interval and $`2 \\times 2`$ table'), ['95\\%', '2 \\times 2']);
  assert.equal(inlineMathAt('$` `$'), null, 'an empty backtick formula is not math');
});

test('an escaped dollar sign is always literal, inside and outside math', () => {
  assert.deepEqual(formulas('It costs \\$5 and \\$x\\$ stays text.'), []);
  assert.equal(shown('It costs \\$5.'), 'It costs $5.');
  assert.deepEqual(formulas('$\\text{price } \\$ p$'), ['\\text{price } \\$ p']);
});

test('display math works as a block, within a line, and as a math fence', () => {
  const block = markdownPreview('Before\n\n$$\n\\bar{y} = \\frac{1}{n}\\sum_i y_i\n$$\n\nAfter');
  assert.deepEqual(block.math.map(item => [item.tex, item.display]), [['\\bar{y} = \\frac{1}{n}\\sum_i y_i', true]]);
  assert.equal(block.fragment.querySelector('div.math-display').parentNode, block.fragment, 'block math is not wrapped in a paragraph');
  assert.deepEqual(block.fragment.querySelectorAll('p').length, 2);
  assert.deepEqual(markdownPreview('Text directly above\n$$ a^2 + b^2 = c^2 $$\nand below').math.map(item => [item.tex, item.display]), [['a^2 + b^2 = c^2', true]]);
  assert.deepEqual(markdownPreview('Inline $$x^2$$ display.').math.map(item => [item.tex, item.display]), [['x^2', true]]);
  assert.deepEqual(markdownPreview('```math\nE = mc^2\n```').math.map(item => [item.tex, item.display]), [['E = mc^2', true]]);
  assert.equal(blockMathAt('$$\na\n\nb\n$$'), null, 'no blank lines inside display math');
  assert.equal(formulas('$$ $$').length, 0);
});

test('code, links and raw HTML are left alone', () => {
  assert.deepEqual(formulas('Use `$x$` in code and\n\n```\n$y$ and $$z$$\n```\n\n    $indented$ code'), []);
  assert.deepEqual(formulas('See https://example.com/?a=$b$c and <https://example.com/$x$>'), []);
  assert.deepEqual(formulas('[label $x$](https://example.com/$y$)'), ['x']);
  assert.deepEqual(formulas('Line one $a\nb$ line two'), [], 'inline math stays on one line');
});

test('formulas are placeholders with their source as fallback text, and cannot be forged', () => {
  const { fragment, math } = markdownPreview('Effect $\\beta$ here.\n\n<span data-math-0="0" class="math">forged</span> <span data-math="0">x</span>');
  assert.equal(math.length, 1);
  assert.equal(math[0].element.className, 'math math-inline');
  assert.equal(math[0].element.textContent, '$\\beta$');
  assert.equal(math[0].element.getAttributeNames().join(), 'class');
  assert.equal([...fragment.querySelectorAll('span')].filter(span => span.textContent === 'forged').length, 1);
  assert.equal(markdownPreview('# Estimating $\\beta$').fragment.querySelector('h1').textContent, 'Estimating $\\beta$');
  // HTML in a formula is text, never markup.
  const hostile = markdownPreview('$<img src=x onerror=alert(1)>$');
  assert.equal(hostile.fragment.querySelector('img'), null);
  assert.equal(hostile.math[0].tex, '<img src=x onerror=alert(1)>');
});

test('tasks and images still line up when a document also contains math', () => {
  const source = '- [ ] cost is $5\n- [x] solve $x^2$\n\n![chart](assets/a.png)';
  const { tasks, math, imageSources, text } = markdownPreview(source);
  assert.equal(tasks.length, 2);
  assert.deepEqual(tasks.map(task => text[task.from]), [' ', 'x']);
  assert.deepEqual(math.map(item => item.tex), ['x^2']);
  assert.deepEqual(imageSources, ['assets/a.png']);
});
