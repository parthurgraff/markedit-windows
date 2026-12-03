# Development

MarkEdit for Windows uses Rust and Tauri 2 for the desktop shell and a JavaScript/TypeScript editor in Microsoft WebView2. The shared editor is adapted from the MIT-licensed MarkEdit project.

## Requirements

- Windows x64 and WebView2.
- Node.js 22.12 or newer.
- Stable Rust with the MSVC target.
- Visual Studio C++ Build Tools and a working Windows SDK.

## Build

GitHub Actions builds the app on every push to `main` (`.github/workflows/windows.yml`), so a local toolchain is optional. To build on your own PC, clone this repository, then:

```powershell
npm ci --ignore-scripts
npm run package
```

The executable is `src-tauri/target/release/MarkEdit.exe`. Run `npm run dev` during development.

The build swaps the shared editor's CDN-loading popover preview for an inert stub (`scripts/build.mjs`, `desktop/no-remote-preview.js`). `scripts/bundle.test.mjs` fails the tests if remote-loading code reaches the bundle.

Math is drawn with KaTeX, bundled locally with its WOFF2 fonts. `desktop/math.mjs` holds the syntax rules, which follow Pandoc, plus an optional `DIGIT_GUARD` setting (off) for dollar signs followed by a digit; `scripts/math.test.mjs` checks the rules against behaviour recorded from Pandoc. Crash recovery lives in `desktop/recovery.mjs` and stores unsaved text in IndexedDB inside the app's WebView2 profile.

## Test

```powershell
npm test
npm run typecheck
npm run test:rust
npm run test:ui
npm run test:ui-export
npm run test:ui-images
npm run test:ui-accessibility
```

Desktop tests require a built executable. They launch a separate app instance with an isolated WebView2 profile and temporary files. Set `MARKEDIT_EXE`, `MARKEDIT_WORK_DIR`, or `MARKEDIT_DEBUG_PORT` to override defaults. Accessibility-check screenshots and measurements go to `MARKEDIT_REVIEW_DIR` when provided.

`npm test` includes focused GFM regression checks for table alignment and parsing, task lists, strikethrough, URL/email autolinks, fenced code, line breaks, tag filtering and sanitization. These are feature compatibility tests, not a claim of full GFM specification conformance. Export tests cover offline HTML serialization, anchors, checkbox state and incomplete resources. The native export test exercises file dialogs, draft preservation, cancellation, PDF creation, offline HTML, empty documents and missing images.

## Package a release

```powershell
npx tauri build --no-bundle
npx tauri bundle --bundles nsis
node scripts/collect-build.mjs out
```

The first command compiles the app. The second builds a per-user installer that registers **Open with** for `.md` and `.markdown` files. The third gathers the installer, a portable folder and `SHA256SUMS.txt` into `out/`. The workflow runs the same three commands and uploads `out/` as the **MarkEdit-Windows-x64** artifact.

Keep the version in `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml` in step. `@tauri-apps/api`, `@tauri-apps/cli` and the `tauri` crate must share the same minor version.

Keep the MIT license and third-party notices with redistributed copies; the installer and the portable folder both include them. Regenerate dependency notices with `node scripts/notices.mjs` after dependency changes.

The `launcher/` folder and `scripts/release.ps1` belong to the original project's npx installer and release flow. This fork does not build, test or publish them.

## Changes to the shared editor code

`CoreEditor/` is the editor from the Mac app, kept as close to the original as possible so later updates can be merged. Two files differ on purpose, and each has tests in `CoreEditor/test/`:

- `src/styling/nodes/link.ts`: link hover is handled by listeners instead of inline `onmouseenter` attributes, which this app's content security policy blocks.
- `src/modules/selection/index.ts`: the caret-visibility checks measure against the editor pane instead of the window. On the Mac the editor fills its window; here a toolbar sits above it, and the old comparison re-scrolled the text on every keystroke whenever the caret was in the lower part of the pane.

## Keeping the preview still while typing

The preview is rebuilt after each edit. Three things keep it from moving when the text on screen has not changed:

- Pictures and diagrams already displayed are carried into the rebuilt preview and replaced only when their successors are ready (`desktop/carry.mjs`, used in `renderPreview`).
- `#preview` sets `overflow-anchor: none`, so the browser does not adjust the scroll position on its own while content loads.
- `renderPreview` restores the scroll position it started with.

If you change how the preview is built, type in a long document that has pictures and diagrams above the visible part and watch that the preview text holds its position.
