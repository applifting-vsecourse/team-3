import assert from 'node:assert/strict';
import { test } from 'node:test';

import { countReferences } from './check-comment-references.mjs';

test('counts every kind of comment', () => {
  const source = [
    '/** Why (#101). */',
    'const a = 1 // because (#102, review #103)',
    'const b = <p>{/* two',
    '  lines (#104) */}</p>',
    '// at the end (#105)',
  ].join('\n');
  assert.equal(countReferences(source), 5);
});

test('a string, a text or a regular expression is no comment', () => {
  const source = [
    'it("joins (#101)", () => open("https://x.cz/#102"))',
    "const a = <p>it's // not (#103) `</p>",
    'const b = /["\'`]\\/\\/ #104/',
    'const c = `// ${a} #105`',
  ].join('\n');
  assert.equal(countReferences(source), 0);
});

test('a colour is no issue', () => {
  assert.equal(countReferences('// #123456 on #1f4c37'), 0);
});
