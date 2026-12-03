// Gathers a finished build into one folder for download: the installer, a
// portable copy, and SHA-256 checksums. Run after:
//   npx tauri build --no-bundle
//   npx tauri bundle --bundles nsis
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { appendFile, copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const release = path.resolve(root, process.env.MARKEDIT_RELEASE_DIR || 'src-tauri/target/release');
const out = path.resolve(root, process.argv[2] || 'out');
const { version } = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));

const exe = ['MarkEdit.exe', 'markedit-rust.exe'].map(name => path.join(release, name)).find(existsSync);
if (!exe) throw new Error(`No compiled app in ${release}. Run: npx tauri build --no-bundle`);
const nsis = path.join(release, 'bundle', 'nsis');
const installers = existsSync(nsis) ? (await readdir(nsis)).filter(name => name.endsWith('-setup.exe')) : [];
if (installers.length > 1) throw new Error(`Expected one installer in ${nsis}, found ${installers.length}.`);

const base = `MarkEdit-${version}-Windows-x64`;
const portable = path.join(out, `${base}-portable`);
await mkdir(portable, { recursive: true });
await copyFile(exe, path.join(portable, 'MarkEdit.exe'));
for (const name of ['README.md', 'LICENSE', 'THIRD-PARTY-NOTICES.txt', 'Example.md']) {
  await copyFile(path.join(root, name), path.join(portable, name));
}

const sha256 = async file => createHash('sha256').update(await readFile(file)).digest('hex');
const sums = [];
if (installers.length === 1) {
  const setup = path.join(out, `${base}-setup.exe`);
  await copyFile(path.join(nsis, installers[0]), setup);
  sums.push([path.basename(setup), await sha256(setup)]);
} else {
  // The portable app is still usable, so keep going and let the workflow flag the run.
  console.log('::warning::No installer was built. Only the portable app is included.');
}
sums.push([`${base}-portable/MarkEdit.exe`, await sha256(path.join(portable, 'MarkEdit.exe'))]);
await writeFile(path.join(out, 'SHA256SUMS.txt'), sums.map(([name, hash]) => `${hash}  ${name}\n`).join(''));
for (const [name, hash] of sums) console.log(`${hash}  ${name}`);

// On GitHub Actions, show what was built and from which commit on the run page.
if (process.env.GITHUB_STEP_SUMMARY) {
  const commit = process.env.GITHUB_SHA ? `Built from commit \`${process.env.GITHUB_SHA}\`.\n\n` : '';
  const missing = installers.length === 1 ? '' : '\n**The installer step failed.** Only the portable app is in this build.\n';
  const rows = sums.map(([name, hash]) => `| ${name} | \`${hash}\` |`).join('\n');
  await appendFile(process.env.GITHUB_STEP_SUMMARY,
    `## MarkEdit ${version} for Windows\n\n${commit}| File | SHA-256 |\n|---|---|\n${rows}\n${missing}`);
}
