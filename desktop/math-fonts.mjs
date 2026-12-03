// Rewrites a KaTeX stylesheet so every font it names is embedded as a data: URL.
// `lookup` maps a font file name (KaTeX_Main-Regular.woff2) to its data: URL.
export function embedFonts(css, lookup) {
  return css
    // Modern browsers all read WOFF2, so the older formats are dropped.
    .replace(/,\s*url\([^)]*\.(?:woff|ttf)\)\s*format\("(?:woff|truetype)"\)/g, '')
    .replace(/url\((?:fonts\/)?([\w-]+\.woff2)\)/g, (match, name) => {
      const dataUrl = lookup.get(name);
      if (!dataUrl) throw new Error(`Math font ${name} is missing from the app.`);
      return `url(${dataUrl})`;
    });
}
