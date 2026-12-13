/**
 * Text drawn as SVG paths (N44, the event's link-preview card): the server's Alpine image has no
 * fonts, so text in an SVG would render as nothing. The glyphs come from the app's own fonts
 * (Geist, Bricolage Grotesque, the @fontsource WOFF files) through opentype.js, and the outlines
 * go into the SVG, which sharp rasterises without any font.
 *
 * @fontsource splits a font into subsets: „latin“ lacks ě š č ř ž ů, which are in „latin-ext“. A
 * face is the subsets in order; each character takes the first one that has it.
 */
import { readFileSync } from 'node:fs';
import { parse, type Font } from 'opentype.js';

export type Face = readonly Font[];

/** A face from its WOFF files (absolute paths), in fallback order. */
export function loadFace(files: readonly string[]): Face {
  return files.map((file) => {
    const data = readFileSync(file);
    // opentype.js wants an ArrayBuffer of exactly the file
    return parse(
      data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    );
  });
}

type Placed = { font: Font; glyph: ReturnType<Font['charToGlyph']>; x: number };

/** Each character's font, glyph and pen position, in px at `size`. */
function place(
  face: Face,
  text: string,
  size: number,
): { glyphs: Placed[]; width: number } {
  const glyphs: Placed[] = [];
  let x = 0;
  let previous: Placed | undefined;
  for (const char of Array.from(text)) {
    const font = face.find((f) => f.charToGlyphIndex(char) > 0) ?? face[0];
    if (!font) break;
    const glyph = font.charToGlyph(char);
    const scale = size / font.unitsPerEm;
    if (previous && previous.font === font) {
      x += font.getKerningValue(previous.glyph, glyph) * scale;
    }
    const placed = { font, glyph, x };
    glyphs.push(placed);
    x += (glyph.advanceWidth ?? 0) * scale;
    previous = placed;
  }
  return { glyphs, width: x };
}

/** How wide `text` is at `size` px. */
export const textWidth = (face: Face, text: string, size: number): number =>
  place(face, text, size).width;

/** `text` cut to `maxWidth` with „…“, at a word's end where one fits; whole when it fits. */
export function fitText(
  face: Face,
  text: string,
  size: number,
  maxWidth: number,
): string {
  const whole = text.trim();
  if (textWidth(face, whole, size) <= maxWidth) return whole;
  const chars = Array.from(whole);
  let fitting = '';
  for (let end = chars.length - 1; end > 0; end--) {
    const candidate = `${chars.slice(0, end).join('').trimEnd()}…`;
    if (textWidth(face, candidate, size) <= maxWidth) {
      fitting = candidate;
      break;
    }
  }
  if (!fitting) return '…';
  // prefer ending at a word when that loses little (a tenth of the width at most), and never
  // on a one-letter word („Letnou a…“): Czech leaves those with the next one
  const words = fitting.slice(0, -1).split(' ');
  if (words.length < 2) return fitting;
  const endsOnLetter = Array.from(words[words.length - 1] ?? '').length === 1;
  words.pop();
  while (
    words.length > 1 &&
    Array.from(words[words.length - 1] ?? '').length === 1
  )
    words.pop();
  const atWord = `${words.join(' ').replace(/[\s–·,:;-]+$/u, '')}…`;
  return endsOnLetter ||
    textWidth(face, atWord, size) >= 0.9 * textWidth(face, fitting, size)
    ? atWord
    : fitting;
}

/**
 * The outline of `text` at `size` px with its baseline at (`x`, `baseline`), as one SVG path's
 * `d`. Empty for empty text.
 */
export function textPathData(
  face: Face,
  text: string,
  size: number,
  x: number,
  baseline: number,
): string {
  return place(face, text, size)
    .glyphs.map(({ glyph, x: dx }) =>
      glyph.getPath(x + dx, baseline, size).toPathData(2),
    )
    .filter(Boolean)
    .join(' ');
}

/**
 * Where the baseline goes for text of `size` px centred in a line box of `lineHeight` starting
 * at `top`, as CSS and Figma place it.
 */
export function baselineIn(
  face: Face,
  size: number,
  top: number,
  lineHeight: number,
): number {
  const font = face[0];
  if (!font) return top + lineHeight * 0.8;
  const ascent = (font.ascender / font.unitsPerEm) * size;
  const descent = (-font.descender / font.unitsPerEm) * size;
  return top + (lineHeight - (ascent + descent)) / 2 + ascent;
}
