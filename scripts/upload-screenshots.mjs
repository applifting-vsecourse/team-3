#!/usr/bin/env node
// Screenshots for a pull request: WebP, uploaded to the `screenshots` release, so they
// never become part of the repository that every `git clone` downloads (AGENTS.md).
//
//   pnpm screenshots <pr-number> <file.png> [<file.jpg> …]
//
// Prints the Markdown to paste into the PR description.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';

const REPO = 'applifting-vsecourse/team-3';
const RELEASE = 'screenshots';

const [pr, ...files] = process.argv.slice(2);
if (!/^\d+$/.test(pr ?? '') || files.length === 0) {
  console.error(
    'Usage: pnpm screenshots <pr-number> <file.png> [<file.jpg> …]',
  );
  process.exit(1);
}

// sharp is a backend dependency already; the root has no image tooling of its own
const sharp = createRequire(
  new URL('../apps/backend/package.json', import.meta.url),
)('sharp');

const outDir = path.join(tmpdir(), 'hobbyhub-screenshots');
mkdirSync(outDir, { recursive: true });

const assets = [];
for (const file of files) {
  // GitHub renames an asset with other characters, and the printed link would break
  const base = path
    .basename(file, path.extname(file))
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9._-]+/g, '-');
  const name = `pr-${pr}--${base}.webp`;
  const out = path.join(outDir, name);
  await sharp(file).webp({ quality: 85, effort: 6 }).toFile(out);
  assets.push({ name, out });
}

// --clobber: uploading the same name again replaces the picture, the links stay
execFileSync(
  'gh',
  [
    'release',
    'upload',
    RELEASE,
    '--repo',
    REPO,
    '--clobber',
    ...assets.map((a) => a.out),
  ],
  { stdio: 'inherit' },
);

for (const { name } of assets) {
  console.log(
    `![${name}](https://github.com/${REPO}/releases/download/${RELEASE}/${name})`,
  );
}
