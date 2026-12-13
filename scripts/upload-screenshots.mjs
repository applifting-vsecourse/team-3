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

// GitHub renames an asset with other characters, and the printed link would break
const assetName = (file) =>
  `pr-${pr}--${path
    .basename(file, path.extname(file))
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^A-Za-z0-9._-]+/g, '-')}.webp`;

// before/detail.png and after/detail.png would both be pr-N--detail.webp: the second
// would silently replace the first, and both printed links would show it
const names = files.map(assetName);
const clashes = files.filter(
  (_, i) => names.indexOf(names[i]) !== names.lastIndexOf(names[i]),
);
if (clashes.length > 0) {
  console.error(
    `These files would get the same name: ${clashes.join(', ')}. Rename them, e.g. detail-before.png and detail-after.png.`,
  );
  process.exit(1);
}

const assets = [];
for (const [i, file] of files.entries()) {
  const out = path.join(outDir, names[i]);
  await sharp(file).webp({ quality: 85, effort: 6 }).toFile(out);
  assets.push({ name: names[i], out });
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
