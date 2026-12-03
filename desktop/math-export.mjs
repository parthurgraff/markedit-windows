// A standalone HTML export cannot load the app's font files, so this builds a copy of
// the KaTeX stylesheet with its fonts embedded. Loaded only when an exported
// document contains math.
import stylesheet from 'katex/dist/katex.min.css?raw';
import { embedFonts } from './math-fonts.mjs';

const fonts = import.meta.glob('../node_modules/katex/dist/fonts/*.woff2', { eager: true, query: '?inline', import: 'default' });
const embedded = new Map(Object.entries(fonts).map(([file, dataUrl]) => [file.slice(file.lastIndexOf('/') + 1), dataUrl]));

export const standaloneMathCss = () => embedFonts(stylesheet, embedded);
