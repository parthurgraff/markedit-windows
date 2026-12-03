// Math syntax for the preview. This file only decides what counts as math; drawing it
// happens later, after sanitizing (see math-render.mjs).
//
//   $...$     inline math, by Pandoc's rule: the opening $ is followed by a non-space
//             character; the first unescaped $ after it must close the formula, with a
//             non-space character before it and no digit after it. Otherwise the text
//             is left alone, so "$5 million to $7 million" stays money, and so does the
//             $500 in "a $500 award raises $y$".
//   $`...`$   inline math, always (GitHub's unambiguous form).
//   $$...$$   display math, on its own lines or within a line.
//   ```math   display math in a fenced block.
//   \$        always a literal dollar sign.
//
// DIGIT_GUARD is an optional extra rule for a $ directly followed by a digit:
//   'off'     Pandoc's rule alone (the setting in use). Rare constructions such as
//             "$500 (US$)" then read as a formula; write \$500 to keep them money.
//   'smart'   it opens a formula only when the text up to the closing $ reads as math:
//             no spaces at all (0.12\sigma, 100/2), or a math symbol such as \ ^ _ = + { } < >
//             (2 \times 2). "$500 (US$)" stays money.
//   'strict'  it is always money and never opens a formula ($`0.05`$ still works).
export const DIGIT_GUARD = 'off';
const guardMode = guard => guard === true ? 'strict' : guard === false ? 'off' : guard;

const isSpace = character => character === undefined || /\s/.test(character);
const isDigit = character => character !== undefined && character >= '0' && character <= '9';

// `source` starts at a dollar sign. Returns { raw, tex, display } or null.
export function inlineMathAt(source, digitGuard = DIGIT_GUARD) {
  if (source[0] !== '$') return null;
  const ticked = /^\$`([^`\n]+)`\$/.exec(source);
  if (ticked) return ticked[1].trim() ? { raw: ticked[0], tex: ticked[1].trim(), display: false } : null;
  if (source[1] === '$') {
    const display = /^\$\$(?!\$)((?:\\[^\n]|[^\\\n$])+)\$\$(?!\$)/.exec(source);
    return display && display[1].trim() ? { raw: display[0], tex: display[1].trim(), display: true } : null;
  }
  const guard = guardMode(digitGuard), digitLed = isDigit(source[1]);
  if (isSpace(source[1]) || (digitLed && guard === 'strict')) return null;
  for (let index = 1; index < source.length; index++) {
    const character = source[index];
    if (character === '\n') return null;
    if (character === '\\') { index++; continue; }
    if (character !== '$') continue;
    if (isSpace(source[index - 1]) || isDigit(source[index + 1])) return null;
    const tex = source.slice(1, index);
    if (digitLed && guard === 'smart' && /\s/.test(tex) && !/[\\^_=+{}<>]/.test(tex)) return null;
    return { raw: source.slice(0, index + 1), tex, display: false };
  }
  return null;
}

// Display math that starts a block: $$ ... $$ with no blank line inside.
export function blockMathAt(source) {
  const match = /^ {0,3}\$\$(?!\$)((?:\\[^]|[^\\$]|\$(?!\$))*?)\$\$[ \t]*(?:\n+|$)/.exec(source);
  if (!match || !match[1].trim() || /\n[ \t]*\n/.test(match[1])) return null;
  return { raw: match[0], tex: match[1].trim(), display: true };
}

// A marked extension. `placeholder(tex, display, block)` returns the HTML to emit.
export function mathExtension(placeholder, digitGuard = DIGIT_GUARD) {
  return {
    extensions: [{
      name: 'blockMath', level: 'block',
      start(source) { const match = /\n {0,3}\$\$/.exec(source); return match ? match.index + 1 : undefined; },
      tokenizer(source) { const found = blockMathAt(source); return found ? { type: 'blockMath', ...found } : undefined; },
      renderer(token) { return placeholder(token.tex, true, true); },
    }, {
      name: 'inlineMath', level: 'inline',
      start(source) { const index = source.indexOf('$'); return index < 0 ? undefined : index; },
      tokenizer(source) { const found = inlineMathAt(source, digitGuard); return found ? { type: 'inlineMath', ...found } : undefined; },
      renderer(token) { return placeholder(token.tex, token.display, false); },
    }],
  };
}
