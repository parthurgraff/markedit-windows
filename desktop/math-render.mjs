// Draws formulas with KaTeX. The library, its stylesheet and its fonts ship inside
// the app and load only when a document contains math.
let loading;
export function loadMath() {
  return loading ??= Promise.all([import('katex'), import('katex/dist/katex.min.css')]).then(([module]) => module.default);
}

// `trust: false` keeps KaTeX from emitting links, images or custom HTML, and the
// limits stop a pathological formula from stalling the preview.
const options = display => ({ displayMode: display, throwOnError: true, output: 'htmlAndMathml', trust: false, strict: 'ignore', maxExpand: 500, maxSize: 25 });

export function renderMath(katex, { element, tex, display }) {
  try {
    // Draw off to the side first: KaTeX empties its target before it can fail.
    const drawn = element.ownerDocument.createElement('span');
    katex.render(tex, drawn, options(display));
    element.replaceChildren(...drawn.childNodes);
  } catch (error) {
    // Leave the formula as typed and say why it could not be drawn.
    element.classList.add('math-error');
    element.title = String(error?.message || error).replace(/^KaTeX parse error:\s*/, '').slice(0, 300);
  }
}
