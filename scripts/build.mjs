import { build, normalizePath } from 'vite';
import path from 'node:path';

// The shared editor's popover preview loads libraries from a CDN at run time.
// The Windows app has its own preview pane and never mounts that popover, so
// swap its renderer for an inert stub and keep remote-loading code out of the build.
// scripts/bundle.test.mjs fails if this ever stops matching.
const noRemotePreview = {
  name: 'markedit:no-remote-preview',
  enforce: 'pre',
  resolveId(source, importer) {
    if (source !== './render' || !importer) return null;
    const from = importer.replace(/\\/g, '/').replace(/[?#].*$/, '');
    if (!from.endsWith('/CoreEditor/src/modules/preview/index.ts')) return null;
    return normalizePath(path.resolve('desktop/no-remote-preview.js'));
  },
};

// The math stylesheet lists each font in three formats. The app's browser engine reads
// WOFF2, so only those files are packaged.
const mathFontsWoff2Only = {
  name: 'markedit:math-fonts-woff2-only',
  enforce: 'pre',
  transform(code, id) {
    if (id.includes('?') || !/katex[\\/]dist[\\/]katex\.min\.css$/.test(id)) return null;
    return code.replace(/,\s*url\([^)]*\.(?:woff|ttf)\)\s*format\("(?:woff|truetype)"\)/g, '');
  },
};

await build({ configFile:false, root:path.resolve('desktop'), base:'./', plugins:[noRemotePreview, mathFontsWoff2Only],
  resolve:{alias:{'@codemirror/lang-html':path.resolve('CoreEditor/src/@vendor/lang-html'),'@codemirror/lang-markdown':path.resolve('CoreEditor/src/@vendor/lang-markdown')}},
  // assetsInlineLimit 0: small fonts must stay files, because the app's policy refuses data: fonts.
  build:{outDir:path.resolve('dist'),emptyOutDir:true,target:'chrome140',assetsInlineLimit:0},
});
