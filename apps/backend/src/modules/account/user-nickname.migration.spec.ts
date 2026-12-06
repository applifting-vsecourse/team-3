import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { anonymizedAccount } from './domain/account-deletion';

/**
 * The nickname migration (#346) splits `name` into first name and surname. An account deleted
 * before it (#64) has `name` = „Smazaný uživatel“ and must not become „Smazaný U.“: it gets the
 * same first name, surname and nickname as an account deleted after it (`anonymizedAccount`).
 * There is no Postgres in unit tests; the SQL was also run on a throwaway database. This keeps
 * the rule from drifting.
 */
const sql = readFileSync(
  join(
    __dirname,
    '../../../prisma/migrations/20261202130000_user_nickname/migration.sql',
  ),
  'utf8',
)
  .replace(/--.*$/gm, '')
  .replace(/\s+/g, ' ')
  .trim();

const anonymized = anonymizedAccount(
  'user-1',
  new Date('2026-12-04T12:00:00Z'),
);

const deletedUpdate =
  /UPDATE "user" SET "firstName" = '([^']*)', "lastName" = '([^']*)' WHERE "deletedAt" IS NOT NULL;/;

describe('migration 20261202130000_user_nickname: accounts deleted before it (#64)', () => {
  it('gives them the first name and surname anonymizedAccount gives', () => {
    const match = deletedUpdate.exec(sql);

    expect(match).not.toBeNull();
    expect(match?.[1]).toBe(anonymized.firstName);
    expect(match?.[2]).toBe(anonymized.lastName);
  });

  it('runs after the split and before the nickname is derived', () => {
    const deleted = sql.search(deletedUpdate);

    expect(deleted).toBeGreaterThan(sql.indexOf('split_part'));
    expect(deleted).toBeLessThan(sql.indexOf('SET "nickname"'));
  });

  it('so the nickname is anonymizedAccount’s too: no surname means the first name alone', () => {
    expect(sql).toContain(`WHEN "lastName" = '' THEN "firstName"`);
    expect(anonymized.lastName).toBe('');
    expect(anonymized.nickname).toBe(anonymized.firstName);
  });
});
