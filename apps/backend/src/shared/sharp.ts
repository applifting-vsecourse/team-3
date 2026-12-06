import type SharpModule from 'sharp';

// `sharp` 0.35 points `types` at an ESM declaration (`index.d.mts`) and the
// backend resolves modules the CommonJS way, so `import * as sharp` is no longer
// callable. A default type import reads that declaration correctly; the value
// still comes from `require`, which is what the compiled CommonJS output does
// anyway. Every use of sharp goes through this file, so there is one place to
// change when the backend moves to `module: node16`.
// eslint-disable-next-line @typescript-eslint/no-require-imports
export const sharp = require('sharp') as typeof SharpModule;
export type { Metadata, ResizeOptions } from 'sharp';
