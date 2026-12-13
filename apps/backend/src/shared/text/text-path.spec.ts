import { join } from 'node:path';
import { fitText, loadFace, textPathData, textWidth } from './text-path';

const face = loadFace(
  ['latin', 'latin-ext'].map((subset) =>
    require.resolve(
      join('@fontsource/geist', 'files', `geist-${subset}-400-normal.woff`),
    ),
  ),
);

describe('text as paths (N44)', () => {
  it('draws Czech letters from latin-ext, which latin lacks', () => {
    // „ř“ is only in latin-ext: without the fallback it would be an empty box (notdef)
    const [latin] = face;
    expect(latin?.charToGlyphIndex('ř')).toBe(0);
    expect(textPathData(face, 'ř', 40, 0, 40)).not.toBe('');
    expect(textWidth(face, 'ř', 40)).toBeGreaterThan(10);
  });

  it('keeps text that fits, cuts the rest with „…“ at a word', () => {
    expect(fitText(face, 'Volejbal', 40, 1000)).toBe('Volejbal');
    const cut = fitText(
      face,
      'Večerní okruh Letnou a Stromovkou – doplňujeme partu na sobotní dlouhý běh',
      68,
      1104,
    );
    expect(cut.endsWith('…')).toBe(true);
    expect(textWidth(face, cut, 68)).toBeLessThanOrEqual(1104);
    expect(cut).not.toMatch(/\s…$/);
    // never ends on a one-letter word, nor throws half the width away for a word's end
    expect(cut).not.toMatch(/ \p{L}…$/u);
    expect(textWidth(face, cut, 68)).toBeGreaterThan(0.85 * 1104);
  });
});
