import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import * as ts from 'typescript';

const SRC = join(__dirname, '..', '..');

/**
 * NotImplementedException marks a programmer's mistake that never reaches a
 * user; the health check answers a machine, not the frontend.
 */
const NOT_A_REFUSAL = /^NotImplementedException$/;
const EXEMPT = new Set(['modules/welcome/controllers/welcome.controller.ts']);

const hasCode = (argument: ts.Expression | undefined): boolean =>
  argument !== undefined &&
  ts.isObjectLiteralExpression(argument) &&
  argument.properties.some(
    (property) =>
      property.name !== undefined &&
      ts.isIdentifier(property.name) &&
      property.name.text === 'code',
  );

/** The exceptions a source builds without a `code` written right in them. */
const withoutCode = (source: string): string[] => {
  const file = ts.createSourceFile('x.ts', source, ts.ScriptTarget.Latest);
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isNewExpression(node)) {
      const name = node.expression.getText(file);
      if (
        name.endsWith('Exception') &&
        !NOT_A_REFUSAL.test(name) &&
        !hasCode(node.arguments?.[0])
      ) {
        const { line } = file.getLineAndCharacterOfPosition(
          node.getStart(file),
        );
        found.push(`${line + 1}: new ${name}`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
};

/**
 * Nest's exceptions built from a string, an array or nothing answer
 * `{ statusCode, message, error }` without a `code`, and the frontend tells
 * refusals apart only by `code` (`apiErrorCode`). Every refusal is built as
 * `new XException({ code, message })`, with the `code` written in place: a
 * variable could hold anything, and this test reads the source, not types. Only
 * the DTO validation answers an array of messages, one per field.
 */
describe('API errors', () => {
  it('every exception the API throws carries a code', () => {
    const offenders = (
      readdirSync(SRC, { recursive: true, encoding: 'utf8' }) as string[]
    )
      .map((file) => file.split(sep).join('/'))
      .filter(
        (file) =>
          file.endsWith('.ts') &&
          !file.endsWith('.spec.ts') &&
          !file.startsWith('generated/') &&
          !file.startsWith('scripts/') &&
          !EXEMPT.has(file),
      )
      .flatMap((file) =>
        withoutCode(readFileSync(join(SRC, file), 'utf8')).map(
          (found) => `${file}:${found}`,
        ),
      );
    expect(offenders).toEqual([]);
  });

  it.each([
    ["new ConflictException('Ne.')"],
    ['new BadRequestException(problems)'],
    ['new UnauthorizedException()'],
    ["new HttpException({ statusCode: 429, message: 'Ne.' }, 429)"],
  ])('finds %s', (source) => {
    expect(withoutCode(source)).toHaveLength(1);
  });

  it('accepts a code in place, also with more fields', () => {
    expect(
      withoutCode(
        "new ConflictException({ code: 'A', message }); new HttpException({ code, ...about }, 402)",
      ),
    ).toEqual([]);
  });
});
