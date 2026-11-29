import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Najdi parťáka visible by default (PO 29. 11.). The migration ran on a real Postgres (PGlite
 * after all earlier migrations) during review; this keeps its rules from drifting: new accounts
 * visible, existing ones visible unless their own skips prove they turned it off.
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
    expect(sql).toContain(
      'ALTER TABLE "user" ALTER COLUMN "partnerDiscoverable" SET DEFAULT true;',
    );
    expect(read('schema.prisma')).toMatch(
      /partnerDiscoverable Boolean @default\(true\)/,
    );
  });

  it('turns on only the accounts that are off, and never one whose own skips show it was on', () => {
    expect(sql).toContain(
      'UPDATE "user" AS u SET "partnerDiscoverable" = true WHERE u."partnerDiscoverable" = false AND NOT EXISTS ( SELECT 1 FROM "partner_skip" AS s WHERE s."skipperId" = u."id" );',
    );
    // being skipped by others says nothing about one's own choice
    expect(sql).not.toContain('"skippedId"');
  });

  it('never turns anyone off', () => {
    expect(sql).not.toMatch(/"partnerDiscoverable" = false\s*(,|WHERE|;)/i);
    expect(sql.match(/UPDATE/g)).toHaveLength(1);
  });
});
