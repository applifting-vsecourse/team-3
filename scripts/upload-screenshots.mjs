#!/usr/bin/env node
// Screenshots for a pull request: WebP, uploaded to the `screenshots` release, so they
// never become part of the repository that every `git clone` downloads (AGENTS.md).
//
//   pnpm screenshots <pr-number> [--replace] <file.png> [<file.jpg> …]
//
// Prints the Markdown to paste into the PR description. A name that is already in the
// release is refused: replacing it would change the picture in older comments too, so
// a new version gets a new name, or --replace says the change is meant.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';

const REPO = 'applifting-vsecourse/team-3';
const RELEASE = 'screenshots';

const fail = (message) => {
  console.error(message);
  process.exit(1);
};

const args = process.argv.slice(2);
const replace = args.includes('--replace');
const [pr, ...rest] = args.filter((a) => a !== '--replace');
if (!/^\d+$/.test(pr ?? '') || rest.length === 0) {
  fail(
    'Usage: pnpm screenshots <pr-number> [--replace] <file.png> [<file.jpg> …]',
  );
}
// pnpm runs the script from the repository root; a relative path means where you typed it
const files = rest.map((f) =>
  path.resolve(process.env.INIT_CWD ?? process.cwd(), f),
);

// sharp is a backend dependency already; the root has no image tooling of its own
let sharp;
try {
  sharp = createRequire(
    new URL('../apps/backend/package.json', import.meta.url),
  )('sharp');
} catch {
  fail('sharp is missing: run `pnpm install` in the repository first.');
}

const gh = (ghArgs, options = {}) => {
  try {
    return execFileSync('gh', ghArgs, { encoding: 'utf8', ...options });
  } catch (error) {
    fail(
      error.code === 'ENOENT'
        ? 'The GitHub CLI `gh` is not installed: https://cli.github.com'
        : 'GitHub refused: check `gh auth status` (or run `gh auth login`) and that you can push to the repository.',
    );
  }
};

// lower case: on Windows and macOS Detail.webp and detail.webp are one temporary file;
// other characters: GitHub would rename the asset and the printed link would break
const baseName = (file) =>
  path
    .basename(file, path.extname(file))
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-');
const names = files.map((file) => `pr-${pr}--${baseName(file)}.webp`);

// pred/detail.png and po/detail.png would both be pr-N--detail.webp, and the second
// would silently replace the first
const clashes = files.filter(
  (_, i) => names.indexOf(names[i]) !== names.lastIndexOf(names[i]),
);
if (clashes.length > 0) {
  fail(
    `These files would get the same name: ${clashes.join(', ')}. Rename them, e.g. detail-pred.png and detail-po.png.`,
  );
}

// asked before converting anything, so a missing login shows at once
const existing = new Set(
  gh([
    'release',
    'view',
    RELEASE,
    '--repo',
    REPO,
    '--json',
    'assets',
    '--jq',
    '.assets[].name',
  ])
    .split('\n')
    .filter(Boolean),
);
const taken = names.filter((name) => existing.has(name));
if (taken.length > 0 && !replace) {
  fail(
    `Already in the release: ${taken.join(', ')}. A new version needs a new name (e.g. -oprava), or add --replace to change the picture everywhere it is linked.`,
  );
}

const outDir = path.join(tmpdir(), 'hobbyhub-screenshots');
mkdirSync(outDir, { recursive: true });
const outs = [];
for (const [i, file] of files.entries()) {
  const out = path.join(outDir, names[i]);
  try {
    // animated: a GIF keeps all its frames (a still picture is unaffected)
    await sharp(file, { animated: true })
      .webp({ quality: 85, effort: 6 })
      .toFile(out);
  } catch {
    fail(`${file} is not a picture that can be converted (or does not exist).`);
  }
  outs.push(out);
}

gh(
  [
    'release',
    'upload',
    RELEASE,
    '--repo',
    REPO,
    ...(replace ? ['--clobber'] : []),
    ...outs,
  ],
  {
    stdio: 'inherit',
  },
);
for (const out of outs) rmSync(out, { force: true });

for (const [i, name] of names.entries()) {
  // the alt text is a start: describe what the picture shows
  console.log(
    `![${baseName(files[i])}](https://github.com/${REPO}/releases/download/${RELEASE}/${name})`,
  );
}
