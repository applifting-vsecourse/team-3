import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Najdi parťáka visible by default (PO 29. 11.), for new accounts only. Existing accounts keep
 * their value: nothing recorded whether a false meant „never chose“ or „turned it off“ (no
 * timestamp or audit row, the onboarding didn't ask, „Vrátit“ deletes the skip rows), so the
 * migration must never switch anyone on. The SQL was also run on PGlite after all earlier
 * migrations (see the module README); this keeps the rule from drifting.
 */
const prisma = join(__dirname, '../../../prisma');
const read = (path: string): string =>
  readFileSync(join(prisma, path), 'utf8')
    .replace(/--.*$/gm, '')
    .replace(/\s+/g, ' ')
    .trim();

describe('migration 20261130000000_partner_visible_default (PO 29. 11.)', () => {
  const sql = read(
    'migrations/20261130000000_partner_visible_default/migration.sql',
  );

  it('makes new accounts visible: the column defaults to true, in the schema too', () => {
    expect(read('schema.prisma')).toMatch(
      /partnerDiscoverable Boolean @default\(true\)/,
    );
  });

  it('changes only the default, never an existing row', () => {
    expect(sql).toBe(
      'ALTER TABLE "user" ALTER COLUMN "partnerDiscoverable" SET DEFAULT true;',
    );
    expect(sql).not.toMatch(/\b(UPDATE|INSERT|DELETE)\b/i);
  });
});
