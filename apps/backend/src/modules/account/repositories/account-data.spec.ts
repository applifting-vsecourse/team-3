import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaService } from '@/core/prisma/prisma.service';
import { mockDeep } from 'jest-mock-extended';
import { AccountRepository } from './account.repository';

/**
 * Every table that points at a user, and what deleting the account does with
 * it (review #574, BE-2). A new table with a user is not in this list, so this
 * test fails until someone decides: export it (`domain/account-export.ts`),
 * delete it or say why it stays (`deleteAccount`, the README of the module).
 *
 * `deleted`: `deleteAccount` removes the person's rows (checked below);
 * `kept`: the row stays under „Smazaný uživatel“ and the reason is the value.
 */
const DELETED = 'deleted';
const HANDLING: Record<string, typeof DELETED | string> = {
  Session: DELETED,
  Account: DELETED,
  UserInterest: DELETED,
  UploadedImage: DELETED, // the profile photo, through deleteImage
  SavedEvent: DELETED,
  EventWaitlist: DELETED,
  NotificationLog: DELETED,
  GroupMember: DELETED,
  Subscription: DELETED,
  EventPromotion: DELETED,
  Topping: DELETED,
  Friendship: DELETED,
  FriendRequestLog: DELETED,
  PartnerSkip: DELETED,
  Notification: DELETED,
  // the row is anonymized, not removed; the inviter stays for the daily limit
  User: 'the row itself: anonymized (anonymizedAccount)',
  // only the back side of User.homeLocality
  Locality: 'the catalog place, not the person’s',
  Event: 'upcoming events are cancelled, past ones show „Smazaný uživatel“',
  Participation: 'upcoming places are withdrawn, past ones are history',
  EventMessage: 'a message others read stays under the anonymized name',
  GroupAnnouncement: 'an announcement the group read stays',
  Rating: 'the ratings others rely on stay; the reports’ snapshots go',
  Report: 'a report is the moderators’ record; the snapshots of ratings go',
  ModerationAction: 'the admin’s audit trail',
  Payment: 'accounting record (onDelete: Restrict)',
  // only `createdById` points to the person, the row is the group's (#631); the anonymized
  // account shows as „Smazaný uživatel“, and an e-mail invite holds the invitee's address,
  // not the deleted person's
  GroupInvite: 'the group’s invite link, its creator anonymized',
  GroupEmailInvite: 'the group’s invitation, its sender anonymized',
};

const schema = readFileSync(
  join(__dirname, '..', '..', '..', '..', 'prisma', 'schema.prisma'),
  'utf8',
);

/** The models with a field of type `User` (a relation to it or back from it). */
const modelsWithUser = [...schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)]
  .filter(([, , body]) =>
    body.split('\n').some((line) => /^\s+\w+\s+User[?[\]]*(\s|$)/.test(line)),
  )
  .map(([, name]) => name);

const delegate = (model: string): string =>
  model.charAt(0).toLowerCase() + model.slice(1);

describe('what deleting an account does with every table that has a user (#594)', () => {
  it('knows every such table, so a new one cannot slip through', () => {
    expect(modelsWithUser.filter((model) => !(model in HANDLING))).toEqual([]);
  });

  it('lists no table that is gone', () => {
    expect(
      Object.keys(HANDLING).filter((m) => !modelsWithUser.includes(m)),
    ).toEqual([]);
  });

  it('removes the rows of every table listed as deleted', async () => {
    const prisma = mockDeep<PrismaService>();
    prisma.$transaction.mockImplementation((async (
      run: (tx: PrismaService) => Promise<unknown>,
    ) => run(prisma)) as never);
    prisma.user.updateMany.mockResolvedValue({ count: 1 });
    prisma.user.findUnique.mockResolvedValue({
      photoImageKey: 'photo',
    } as never);
    // admin of no group: what happens to their groups is BE-1, tested in account.repository.spec
    prisma.groupMember.findMany.mockResolvedValue([]);
    prisma.participation.findMany.mockResolvedValue([]);
    prisma.rating.findMany.mockResolvedValue([]);
    prisma.participantRating.findMany.mockResolvedValue([]);

    await new AccountRepository(prisma).deleteAccount(
      'u1',
      new Date('2026-12-05T12:00:00Z'),
    );

    // a call counts when it is about this person: their id, or their photo's key
    const aboutThem = (mock: unknown): boolean =>
      (mock as jest.Mock).mock.calls.some((args) =>
        /"(u1|photo)"/.test(JSON.stringify(args)),
      );
    const removed = (model: string): boolean => {
      const table = prisma[delegate(model) as 'session'];
      return aboutThem(table.deleteMany) || aboutThem(table.delete);
    };
    expect(
      Object.entries(HANDLING)
        .filter(([, handling]) => handling === DELETED)
        .map(([model]) => model)
        .filter((model) => !removed(model)),
    ).toEqual([]);
  });
});
