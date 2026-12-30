import type { PrismaClient } from '@/generated/prisma/client';
import { mockDeep } from 'jest-mock-extended';
import { restoreUnlessHeld } from './event-holds';

const now = new Date('2026-12-29T10:00:00Z');

describe('restoreUnlessHeld', () => {
  it('locks the events it publishes in id order, before it writes (ADR 0001)', async () => {
    const tx = mockDeep<PrismaClient>();
    const order: string[] = [];
    tx.$executeRaw.mockImplementation(((
      sql: TemplateStringsArray,
      id: string,
    ) => {
      order.push(`${sql.join('?')} ${id}`);
      return Promise.resolve(1);
    }) as never);
    tx.event.updateMany.mockImplementation((() => {
      order.push('publish');
      return Promise.resolve({ count: 2 });
    }) as never);

    await restoreUnlessHeld(
      tx,
      [
        { id: 'm2', targetId: 'e2' },
        { id: 'm3', targetId: 'e3' },
        { id: 'm1', targetId: 'e1' },
      ],
      new Map([['e3', { id: 'block1', reason: 'Spam' }]]),
      'admin1',
      now,
    );

    expect(order).toEqual([
      'SELECT 1 FROM "event" WHERE "id" = ? FOR UPDATE e1',
      'SELECT 1 FROM "event" WHERE "id" = ? FOR UPDATE e2',
      'publish',
    ]);
  });
});
