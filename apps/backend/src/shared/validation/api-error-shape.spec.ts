import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';

const SRC = join(__dirname, '..', '..');

/**
 * Nest's exceptions built from a string, an array or nothing answer
 * `{ statusCode, message, error }` without a `code`, and the frontend tells
 * refusals apart only by `code` (`apiErrorCode`). Every refusal is built as
 * `new XException({ code, message })`; a business refusal passed as an array
 * would also look like the DTO's validation errors. NotImplementedException
 * marks a programmer's mistake that never reaches a user.
 */
const WITHOUT_CODE =
  /new (?!NotImplementedException)(\w+Exception)\(\s*(?:['"`[]|\))/g;

describe('API errors', () => {
  it('every exception the API throws carries a code and a message', () => {
    const offenders = (
      readdirSync(SRC, { recursive: true, encoding: 'utf8' }) as string[]
    )
      .filter(
        (file) =>
          file.endsWith('.ts') &&
          !file.endsWith('.spec.ts') &&
          !file.startsWith(`generated${sep}`) &&
          !file.startsWith(`scripts${sep}`),
      )
      .flatMap((file) =>
        [...readFileSync(join(SRC, file), 'utf8').matchAll(WITHOUT_CODE)].map(
          (match) => `${file.split(sep).join('/')}: ${match[0]}`,
        ),
      );
    expect(offenders).toEqual([]);
  });
});
