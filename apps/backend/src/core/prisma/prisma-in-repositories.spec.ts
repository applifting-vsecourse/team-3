import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const SRC = join(__dirname, '..', '..');

/**
 * Where the Prisma client and its types may be used besides repositories:
 * the client itself, BetterAuth's adapter, the seed and the main-flow check,
 * the `where` builders in `domain/` (pure, tested functions, AGENTS.md), the
 * image helpers that run on a repository's transaction, and the health check,
 * which asks the database itself whether it answers.
 */
const ALLOWED = [
  /^core[/\\]prisma[/\\]/,
  /^generated[/\\]/,
  /^shared[/\\]auth[/\\]/,
  /^scripts[/\\]/,
  /[/\\]domain[/\\]/,
  /[/\\]repositories[/\\]/,
  /^shared[/\\]image[/\\]image-records\.ts$/,
  /^modules[/\\]welcome[/\\]controllers[/\\]welcome\.controller\.ts$/,
];

const usesPrisma = (source: string): boolean =>
  /from '@\/(core\/prisma\/prisma\.service|generated\/prisma\/[^']+)'/.test(
    source,
  );

describe('Prisma only in repositories', () => {
  it('no service, controller or guard imports the Prisma client or its types', () => {
    const offenders = (
      readdirSync(SRC, { recursive: true, encoding: 'utf8' }) as string[]
    )
      .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
      .filter((file) => !ALLOWED.some((allowed) => allowed.test(file)))
      .filter((file) => usesPrisma(readFileSync(join(SRC, file), 'utf8')))
      .map((file) => relative(SRC, join(SRC, file)).split(sep).join('/'));
    expect(offenders).toEqual([]);
  });
});
