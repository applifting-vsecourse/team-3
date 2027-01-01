// Issue and review numbers in comments may only go down (AGENTS.md › Frontend code): a comment says
// why, and `git blame` holds the rest. Fails when an app has more of them than its limit.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

/** Lower a number to what the check prints after removing some; never raise it. */
const LIMITS = { 'apps/backend': 1742, 'apps/frontend': 1774 };
const SKIPPED = new Set([
  'node_modules',
  'dist',
  'generated',
  'routeTree.gen.ts',
]);

/** Numbers in the comments of one file: read by TypeScript's parser, so a string or a text isn't one. */
export function countReferences(source, fileName = 'file.tsx') {
  const file = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
  );
  const comments = new Map();
  const visit = (node) => {
    const children = node.getChildren(file);
    // the text between two tags can hold „//“ and still be no comment
    if (children.length === 0 && node.kind !== ts.SyntaxKind.JsxText) {
      for (const range of [
        ...(ts.getTrailingCommentRanges(source, node.pos) ?? []),
        ...(ts.getLeadingCommentRanges(source, node.pos) ?? []),
      ]) {
        comments.set(range.pos, source.slice(range.pos, range.end));
      }
    }
    children.forEach(visit);
  };
  visit(file);
  return [...comments.values()].reduce(
    (count, comment) => count + (comment.match(/#\d{2,4}\b/g)?.length ?? 0),
    0,
  );
}

function sourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (SKIPPED.has(entry.name)) return [];
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

function check() {
  const root = fileURLToPath(new URL('..', import.meta.url));
  for (const [app, limit] of Object.entries(LIMITS)) {
    const count = sourceFiles(join(root, app, 'src'))
      .map((path) =>
        countReferences(readFileSync(path, 'utf8'), relative(root, path)),
      )
      .reduce((sum, inFile) => sum + inFile, 0);
    if (count > limit) {
      process.exitCode = 1;
      console.error(
        `${app}: ${count} issue or review numbers in comments, the limit is ${limit}. ` +
          'Write the reason into the comment without the number.',
      );
    } else {
      console.log(
        `${app}: ${count} issue or review numbers in comments (limit ${limit})`,
      );
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) check();
