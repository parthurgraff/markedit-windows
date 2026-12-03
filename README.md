<p align="center">
  <img src="desktop/icon.png" width="96" alt="MarkEdit for Windows icon">
</p>

# MarkEdit for Windows

A free and open-source Markdown editor for Windows. Write, preview, and read your local Markdown files in a simple desktop app.

Inspired by **[MarkEdit](https://github.com/MarkEdit-app/MarkEdit)** for macOS. This independent Windows adaptation reuses its MIT-licensed CodeMirror editor, with a Rust and Tauri desktop shell.

## Preview

![MarkEdit for Windows — editing and live preview](Screenshots/Light.png)

<details>
<summary>Dark mode</summary>

![MarkEdit for Windows — dark reading mode](Screenshots/Dark.png)

</details>

## Features

- Write, Split, and Read layouts, with light and dark themes.
- Live preview for Markdown, tables, task lists, callouts, and Mermaid diagrams.
- Standalone HTML and PDF export, with embedded local images and diagrams.
- Image insertion by file selection, clipboard paste, or drag and drop.
- Keyboard shortcuts, find and replace, and undo/redo.
- H1-based filename suggestions and a compact YAML frontmatter table.
- Local files, explicit saves, and no account required.

## Installation

This is a personal fork of [gregomuraca/markedit-windows](https://github.com/gregomuraca/markedit-windows). It publishes no releases and downloads nothing from the original project. Every build is compiled by GitHub Actions from the code in this repository:

1. Open the **Actions** tab, pick the latest successful **Windows build and tests** run, and download **MarkEdit-Windows-x64** under **Artifacts**.
2. Unzip it. Run **`MarkEdit-<version>-Windows-x64-setup.exe`** to install for the current user (Start menu entry, uninstaller, and **Open with** for `.md` files), or open **`MarkEdit.exe`** in the `-portable` folder without installing.

Requires **Windows 10 or 11, x64**, and the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/), which Windows 11 includes. The executables are unsigned, so Windows SmartScreen asks for confirmation the first time. `SHA256SUMS.txt` and the run summary list the checksums of each build, and the summary names the commit it was built from.

To update, run a newer setup file over the installed copy, or replace the portable folder. Keep your Markdown documents and their `assets` folders together.

## Using MarkEdit

Open a Markdown file with **Ctrl+O**, save with **Ctrl+S**, or start a new document with **Ctrl+N**. Use **Ctrl+B** for bold, **Ctrl+I** for italic, **Ctrl+1–6** for headings, and **Ctrl+F** for find and replace.

Images are copied to an `assets` folder beside the document. Saving a new document or choosing Save As suggests a filename from its first H1.

Saving a copy into another folder also copies its referenced local images, preserving their relative paths. Identical images already there are reused; a different image at the same path stops the save so it cannot be overwritten. The original document and images remain in place. Images that were already unavailable remain labeled in the preview.

Choose **Export → HTML… or PDF…** in the toolbar or **File → Export** to export the current draft. HTML files include their styles, local images and diagrams for offline viewing. PDFs use a light A4 layout. Exporting leaves your Markdown file and unsaved changes untouched; missing images or invalid diagrams remain labeled in the output.

The preview supports GFM tables and alignment, task lists, strikethrough, autolinks and fenced code, plus GitHub-style alerts. Active HTML is sanitized; remote images are not fetched. It does not reproduce every GitHub rendering behavior.

The app uses explicit saves. Autosave, crash recovery, tabs and math rendering are not included. Files and images can be up to 20 MB; live preview and export support up to one million characters. Exported documents can be up to 64 MB.

## Contributing

For bugs or focused improvements to the original project, [open an issue](https://github.com/gregomuraca/markedit-windows/issues) or a pull request there. Please keep changes focused on a simple Windows Markdown editor.

See [development instructions](DEVELOPMENT.md) to build and test the app.

## License and acknowledgments

Released under the **[MIT License](LICENSE)**. The original MarkEdit copyright and license notice are preserved. Dependencies retain their own licenses; see [third-party notices](THIRD-PARTY-NOTICES.txt).

Thanks to **[MarkEdit](https://github.com/MarkEdit-app/MarkEdit)** and **[CodeMirror 6](https://codemirror.net/)**. This is a community Windows project, not an official release from the MarkEdit team.
