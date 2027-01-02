/**
 * #467: the main flow through the real API on a real database, as a user
 * would go through it: sign-up → e-mail verification → an event with
 * approval → a request → approval → a full event → cancellation. On the way
 * it checks what tests over a mocked Prisma cannot (BE-4, #594): two people
 * racing for the last place, two leaving a full event at once, two admins leaving a group at once, a stranger
 * refused with 403, an admin deleting the account while the other leaves,
 * a group restored while its organizer is unblocked, two toppings at once with one left
 * (#763), and two members-only events at once with one free left. It boots the whole app the way main.ts does
 * (`configureApp`), on a random port, and talks to it over HTTP with each
 * user's own cookies.
 *
 * It needs a throwaway database with the migrations applied and no e-mail
 * service, so the simulated inbox (#58) holds the verification e-mails. It can
 * run again on the same database. CI runs it against a throwaway Postgres;
 * locally pass DATABASE_URL explicitly, or dotenv takes the dev database from
 * apps/backend/.env:
 *
 *   DATABASE_URL=<throwaway db> pnpm backend migrate
 *   DATABASE_URL=<throwaway db> pnpm backend check:main-flow
 *
 * Don't point it at a database you care about: each run adds users (one of
 * them a superadmin), a cancelled event, a few full events and groups from the races, and it adds
 * a one-activity catalog („Test toku“, slug `flow-check`). It exits with 1
 * when any step fails.
 */
import { AddressInfo } from 'node:net';
import { AppModule } from '@/app.module';
import { configureApp } from '@/core/configure-app';
import { PrismaService } from '@/core/prisma/prisma.service';
import { PRICES } from '@/modules/premium/domain/plan';
import {
  STARTER_MEMBERS_ONLY_EVENTS,
  STARTER_TOPPINGS,
} from '@/modules/premium/domain/starter';
import { SIGN_UP_CONSENT } from '@/shared/auth/domain/consent';
import { signUpNames } from '@/shared/auth/domain/name-policy';
import { Config } from '@/shared/config/config.service';
import { NestFactory } from '@nestjs/core';

const PASSWORD = 'hobbyhub-flow-2026';
const DAY_MS = 24 * 60 * 60 * 1000;

class StepFailed extends Error {}

/** One person in the flow: their own cookies, like a browser of their own. */
class Client {
  private readonly cookies = new Map<string, string>();

  constructor(
    private readonly baseUrl: string,
    private readonly origin: string,
    readonly email: string,
  ) {}

  async request(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<{ status: number; json: unknown; response: Response }> {
    const url = path.startsWith('http') ? path : `${this.baseUrl}${path}`;
    const response = await fetch(url, {
      method,
      redirect: 'manual',
      headers: {
        origin: this.origin,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(this.cookies.size > 0 ? { cookie: this.cookieHeader() } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const line of response.headers.getSetCookie()) {
      const [pair] = line.split(';');
      const index = pair.indexOf('=');
      this.cookies.set(pair.slice(0, index).trim(), pair.slice(index + 1));
    }
    const text = await response.text();
    let json: unknown;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = text;
    }
    return { status: response.status, json, response };
  }

  private cookieHeader(): string {
    return [...this.cookies]
      .map(([name, value]) => `${name}=${value}`)
      .join('; ');
  }
}

const step = async (label: string, run: () => Promise<void>): Promise<void> => {
  try {
    await run();
    console.log(`ok   ${label}`);
  } catch (error) {
    console.log(`FAIL ${label}`);
    throw error;
  }
};

const expectStatus = (
  label: string,
  result: { status: number; json: unknown },
  expected: number,
): void => {
  if (result.status !== expected) {
    throw new StepFailed(
      `${label}: expected HTTP ${expected}, got ${result.status} ${JSON.stringify(result.json)}`,
    );
  }
};

const field = (value: unknown, key: string): unknown =>
  value && typeof value === 'object'
    ? (value as Record<string, unknown>)[key]
    : undefined;

/**
 * The bell's number (#596, N13): unread upozornění that still wait for the user. The upozornění
 * go out after the answer, so it is asked again for a while before it counts as wrong.
 */
const expectBell = async (client: Client, expected: number): Promise<void> => {
  let count: unknown;
  for (let attempt = 0; attempt < 20; attempt++) {
    const bell = await client.request('GET', '/api/notifications/unread-count');
    expectStatus('bell', bell, 200);
    count = field(bell.json, 'count');
    if (count === expected) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new StepFailed(
    `the bell: expected ${expected}, got ${JSON.stringify(count)}`,
  );
};

/** Signs up, follows the link from the simulated inbox and ends signed in. */
const signUpAndVerify = async (
  client: Client,
  name: string,
  frontendUrl: string,
): Promise<void> => {
  const up = await client.request('POST', '/api/auth/sign-up/email', {
    ...signUpNames(name),
    email: client.email,
    password: PASSWORD,
    callbackURL: `${frontendUrl}/email-overen`,
    ...SIGN_UP_CONSENT,
  });
  expectStatus(`sign-up ${client.email}`, up, 200);

  const inbox = await client.request('POST', '/api/simulated-inbox', {
    email: client.email,
    password: PASSWORD,
  });
  expectStatus(`simulated inbox ${client.email}`, inbox, 200);
  const messages = field(inbox.json, 'messages');
  const html = Array.isArray(messages)
    ? String(field(messages[0], 'html') ?? '')
    : '';
  const href = /href="([^"]*verify-email[^"]*)"/
    .exec(html)?.[1]
    ?.replace(/&amp;/g, '&');
  if (!href) throw new StepFailed(`no verification link for ${client.email}`);
  // the e-mail links to BACKEND_URL; the check listens on its own port
  const link = new URL(href);

  const verified = await client.request(
    'GET',
    `${link.pathname}${link.search}`,
  );
  if (verified.status >= 400) {
    expectStatus(`verification link ${client.email}`, verified, 302);
  }
  // an invalid or expired token still redirects, with ?error= in Location
  const location = verified.response.headers.get('location');
  const verifyError = location
    ? new URL(location, link).searchParams.get('error')
    : null;
  if (verifyError) {
    throw new StepFailed(
      `verification link ${client.email}: redirected with error ${verifyError}`,
    );
  }

  // #300 signs in after verification; sign in explicitly when it did not
  let profile = await client.request('GET', '/api/me/profile');
  if (profile.status === 401) {
    const signIn = await client.request('POST', '/api/auth/sign-in/email', {
      email: client.email,
      password: PASSWORD,
    });
    expectStatus(`sign-in ${client.email}`, signIn, 200);
    profile = await client.request('GET', '/api/me/profile');
  }
  expectStatus(`profile after verification ${client.email}`, profile, 200);
};

const main = async (): Promise<void> => {
  const app = await NestFactory.create(AppModule, {
    logger: ['error', 'warn'],
  });
  const config = app.get(Config);
  configureApp(app, config);
  await app.listen(0, '127.0.0.1');
  const { port } = app.getHttpServer().address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;
  const prisma = app.get(PrismaService);

  try {
    // the smallest catalog an event needs; the full one is the seed's job
    const category = await prisma.activityCategory.upsert({
      where: { slug: 'flow-check' },
      create: {
        slug: 'flow-check',
        name: 'Test toku',
        icon: 'circle',
        sortOrder: 999,
      },
      update: {},
    });
    const activity = await prisma.activity.upsert({
      where: { slug: 'flow-check' },
      create: {
        slug: 'flow-check',
        name: 'Test toku',
        categoryId: category.id,
        sortOrder: 999,
      },
      update: {},
    });
    const locality = await prisma.locality.upsert({
      where: { slug: 'flow-check' },
      create: { slug: 'flow-check', name: 'Praha', lat: 50.0755, lng: 14.4378 },
      update: {},
    });

    const run = Date.now().toString(36);
    const user = (name: string): Client =>
      new Client(
        baseUrl,
        config.frontendUrl,
        `flow-${name}-${run}@example.com`,
      );
    const organizer = user('organizer');
    const participant = user('participant');
    const latecomer = user('latecomer');

    await step('sign-up and e-mail verification of three users', async () => {
      await signUpAndVerify(
        organizer,
        'Olga Organizátorka',
        config.frontendUrl,
      );
      await signUpAndVerify(participant, 'Petr Účastník', config.frontendUrl);
      await signUpAndVerify(latecomer, 'Lucie Pozdní', config.frontendUrl);
    });

    let eventId = '';
    await step(
      'organizer creates an event with approval for one person',
      async () => {
        const created = await organizer.request('POST', '/api/events', {
          title: 'Test hlavního toku',
          activityId: activity.id,
          localityId: locality.id,
          lat: locality.lat,
          lng: locality.lng,
          address: 'Testovací 1',
          startsAt: new Date(Date.now() + 2 * DAY_MS).toISOString(),
          minParticipants: 1,
          maxParticipants: 1,
          approvalMode: 'approval',
        });
        expectStatus('create event', created, 201);
        eventId = String(field(created.json, 'id') ?? '');
        if (!eventId)
          throw new StepFailed(
            `no event id in ${JSON.stringify(created.json)}`,
          );
      },
    );

    await step('participant asks to join and waits for approval', async () => {
      const joined = await participant.request(
        'POST',
        `/api/events/${eventId}/participation`,
        {},
      );
      expectStatus('join', joined, 200);
      const detail = await participant.request('GET', `/api/events/${eventId}`);
      expectStatus('detail', detail, 200);
      if (field(detail.json, 'myParticipation') !== 'pending') {
        throw new StepFailed(
          `expected pending, got ${JSON.stringify(field(detail.json, 'myParticipation'))}`,
        );
      }
      // the request waits for the organizer: the bell says so (#596, N13)
      await expectBell(organizer, 1);
    });

    await step('organizer approves the request', async () => {
      const list = await organizer.request(
        'GET',
        `/api/events/${eventId}/participants`,
      );
      expectStatus('participants', list, 200);
      const requests = field(list.json, 'requests');
      const requestId = Array.isArray(requests)
        ? field(requests[0], 'id')
        : undefined;
      if (typeof requestId !== 'string') {
        throw new StepFailed(`no request in ${JSON.stringify(list.json)}`);
      }
      const approved = await organizer.request(
        'POST',
        `/api/events/${eventId}/participants/approve`,
        {
          userIds: [requestId],
        },
      );
      expectStatus('approve', approved, 200);
      const detail = await participant.request('GET', `/api/events/${eventId}`);
      expectStatus('event detail after approval', detail, 200);
      if (field(detail.json, 'myParticipation') !== 'approved') {
        throw new StepFailed(
          `expected approved, got ${JSON.stringify(field(detail.json, 'myParticipation'))}`,
        );
      }
      // decided: it no longer waits, though the upozornění stays unread (#596, N13)
      await expectBell(organizer, 0);
    });

    // #346 on a real database: who manages the event sees the applicant's full name,
    // the applicant sees the organizer by the nickname alone
    await step(
      'the organizer sees the full name, the participant only the nickname',
      async () => {
        const list = await organizer.request(
          'GET',
          `/api/events/${eventId}/participants`,
        );
        expectStatus('participants', list, 200);
        const participants = field(list.json, 'participants');
        const first = Array.isArray(participants) ? participants[0] : undefined;
        if (
          field(first, 'nickname') !== 'Petr Ú.' ||
          field(first, 'fullName') !== 'Petr Účastník'
        ) {
          throw new StepFailed(
            `expected Petr Ú. / Petr Účastník, got ${JSON.stringify(first)}`,
          );
        }
        const detail = await participant.request(
          'GET',
          `/api/events/${eventId}`,
        );
        expectStatus('detail', detail, 200);
        const shown = field(detail.json, 'organizer');
        if (
          field(shown, 'nickname') !== 'Olga O.' ||
          field(shown, 'fullName') !== null ||
          JSON.stringify(detail.json).includes('Olga Organizátorka')
        ) {
          throw new StepFailed(
            `expected the organizer as Olga O. without the full name, got ${JSON.stringify(shown)}`,
          );
        }
      },
    );

    await step('the event is full: nobody else gets in', async () => {
      const refused = await latecomer.request(
        'POST',
        `/api/events/${eventId}/participation`,
        {},
      );
      expectStatus('join a full event', refused, 409);
      if (!JSON.stringify(refused.json).includes('EVENT_FULL')) {
        throw new StepFailed(
          `expected EVENT_FULL, got ${JSON.stringify(refused.json)}`,
        );
      }
    });

    // #346, the other roles: a stranger sees the nickname, a friend and a group's admin the full
    // name. On a real database, so the rule's relation filters run as they do in production.
    const idOf = async (client: Client): Promise<string> => {
      const profile = await client.request('GET', '/api/me/profile');
      expectStatus('own profile', profile, 200);
      return String(field(profile.json, 'id') ?? '');
    };
    const namesOn = async (
      viewer: Client,
      personId: string,
    ): Promise<{ nickname: unknown; fullName: unknown }> => {
      const profile = await viewer.request('GET', `/api/users/${personId}`);
      expectStatus('public profile', profile, 200);
      return {
        nickname: field(profile.json, 'nickname'),
        fullName: field(profile.json, 'fullName'),
      };
    };
    let participantId = '';
    let latecomerId = '';
    await step(
      'a stranger sees the nickname, a friend the full name',
      async () => {
        participantId = await idOf(participant);
        latecomerId = await idOf(latecomer);
        const stranger = await namesOn(latecomer, participantId);
        if (stranger.nickname !== 'Petr Ú.' || stranger.fullName !== null) {
          throw new StepFailed(
            `a stranger expected Petr Ú. without the full name, got ${JSON.stringify(stranger)}`,
          );
        }
        // asking each other is accepting (#307)
        const asked = await latecomer.request(
          'POST',
          `/api/friends/${participantId}`,
        );
        expectStatus('friend request', asked, 200);
        const accepted = await participant.request(
          'POST',
          `/api/friends/${latecomerId}`,
        );
        expectStatus('friend request back', accepted, 200);
        const friend = await namesOn(latecomer, participantId);
        if (friend.fullName !== 'Petr Účastník') {
          throw new StepFailed(
            `a friend expected Petr Účastník, got ${JSON.stringify(friend)}`,
          );
        }
      },
    );

    await step(
      "a group's admin sees a member's full name, the member the admin's nickname",
      async () => {
        const created = await organizer.request('POST', '/api/groups', {
          name: `Test toku ${run}`,
          activityId: activity.id,
          localityId: locality.id,
          type: 'public',
        });
        expectStatus('create group', created, 201);
        const groupId = String(field(created.json, 'id') ?? '');
        const joined = await latecomer.request(
          'POST',
          `/api/groups/${groupId}/join`,
          {},
        );
        expectStatus('join group', joined, 200);
        const members = await organizer.request(
          'GET',
          `/api/groups/${groupId}/members`,
        );
        expectStatus('group members', members, 200);
        const list = field(members.json, 'members');
        const member = Array.isArray(list)
          ? list.find((entry) => field(entry, 'userId') === latecomerId)
          : undefined;
        if (field(member, 'fullName') !== 'Lucie Pozdní') {
          throw new StepFailed(
            `the admin expected Lucie Pozdní, got ${JSON.stringify(member)}`,
          );
        }
        const page = await latecomer.request('GET', `/api/groups/${groupId}`);
        expectStatus('group page', page, 200);
        const admins = field(page.json, 'admins');
        const admin = Array.isArray(admins) ? admins[0] : undefined;
        if (
          field(admin, 'nickname') !== 'Olga O.' ||
          field(admin, 'fullName') !== null
        ) {
          throw new StepFailed(
            `the member expected the admin as Olga O., got ${JSON.stringify(admin)}`,
          );
        }
      },
    );

    // BE-4 (#594, #574): what a mock cannot show — the row locks on a real database, and the
    // guards over HTTP. A race is caught only when the two requests really meet, so each one
    // runs a few times: without the lock a round may still pass by luck, with it a round never
    // fails.
    // the organizer creates 17 events and groups in a run, the limit is 20 an hour: a fourth
    // round would need another user
    const RACE_ROUNDS = 3;
    /** How many transactions wait for a row lock on a group right now. */
    const waitingForGroup = async (): Promise<number> => {
      const [row] = await prisma.$queryRaw<{ count: number }[]>`
        SELECT count(*)::int AS count FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock'
          AND query LIKE '%FROM "group" WHERE%FOR UPDATE%'`;
      return row?.count ?? 0;
    };
    const statusesOf = (results: { status: number }[]): string =>
      results
        .map(({ status }) => status)
        .sort()
        .join(',');

    await step(
      'two people take the last place at once: exactly one gets it',
      async () => {
        for (let round = 1; round <= RACE_ROUNDS; round++) {
          const created = await organizer.request('POST', '/api/events', {
            title: `Souběh o poslední místo ${round}`,
            activityId: activity.id,
            localityId: locality.id,
            lat: locality.lat,
            lng: locality.lng,
            address: 'Testovací 1',
            startsAt: new Date(Date.now() + 2 * DAY_MS).toISOString(),
            minParticipants: 1,
            maxParticipants: 1,
            approvalMode: 'open',
          });
          expectStatus('create event', created, 201);
          const raceId = String(field(created.json, 'id') ?? '');
          const joins = await Promise.all(
            [participant, latecomer].map((client) =>
              client.request('POST', `/api/events/${raceId}/participation`, {}),
            ),
          );
          const refused = joins.find(({ status }) => status === 409);
          if (
            statusesOf(joins) !== '200,409' ||
            !JSON.stringify(refused?.json).includes('EVENT_FULL')
          ) {
            throw new StepFailed(
              `round ${round}: expected one 200 and one 409 EVENT_FULL, got ${JSON.stringify(joins.map(({ status, json }) => ({ status, json })))}`,
            );
          }
          const approved = await prisma.participation.count({
            where: { eventId: raceId, status: 'approved' },
          });
          if (approved !== 1) {
            throw new StepFailed(
              `round ${round}: expected 1 approved place, the database has ${approved}`,
            );
          }
        }
      },
    );

    const waiters = [user('waiter-1'), user('waiter-2'), user('waiter-3')];
    // from a user with no events yet: the organizer is at the hourly limit
    const host = user('host');
    await step(
      'two people leave a full event at once: the two who waited get the places',
      async () => {
        await Promise.all([
          signUpAndVerify(waiters[0], 'Nina Náhradní', config.frontendUrl),
          signUpAndVerify(waiters[1], 'Oto Náhradní', config.frontendUrl),
          signUpAndVerify(waiters[2], 'Pavla Náhradní', config.frontendUrl),
        ]);
        await signUpAndVerify(host, 'Hana Hostitelka', config.frontendUrl);
        for (let round = 1; round <= RACE_ROUNDS; round++) {
          const created = await host.request('POST', '/api/events', {
            title: `Souběh odhlášení ${round}`,
            activityId: activity.id,
            localityId: locality.id,
            lat: locality.lat,
            lng: locality.lng,
            address: 'Testovací 1',
            startsAt: new Date(Date.now() + 3 * DAY_MS).toISOString(),
            minParticipants: 1,
            maxParticipants: 2,
            approvalMode: 'open',
          });
          expectStatus('create event', created, 201);
          const raceId = String(field(created.json, 'id') ?? '');
          for (const client of [participant, latecomer]) {
            expectStatus(
              'join',
              await client.request(
                'POST',
                `/api/events/${raceId}/participation`,
                {},
              ),
              200,
            );
          }
          // one after another: the order they came in decides
          for (const client of waiters) {
            expectStatus(
              'wait for a place',
              await client.request('POST', `/api/events/${raceId}/waitlist`),
              200,
            );
          }
          const left = await Promise.all(
            [participant, latecomer].map((client) =>
              client.request('DELETE', `/api/events/${raceId}/participation`),
            ),
          );
          const [approved, waiting] = await Promise.all([
            prisma.participation.findMany({
              where: { eventId: raceId, status: 'approved' },
              select: { user: { select: { email: true } } },
            }),
            prisma.eventWaitlist.findMany({
              where: { eventId: raceId },
              select: { user: { select: { email: true } } },
            }),
          ]);
          const emailsOf = (rows: { user: { email: string } }[]): string =>
            rows
              .map((row) => row.user.email)
              .sort()
              .join(',');
          if (
            emailsOf(approved) !==
              [waiters[0].email, waiters[1].email].sort().join(',') ||
            emailsOf(waiting) !== waiters[2].email
          ) {
            throw new StepFailed(
              `round ${round} (leaving answered ${statusesOf(left)}): expected the first two waiters in and the third waiting, got in: ${emailsOf(approved)}, waiting: ${emailsOf(waiting)}`,
            );
          }
        }
      },
    );

    await step(
      'a place is freed for somebody who is deleting the account: neither request fails',
      async () => {
        const created = await host.request('POST', '/api/events', {
          title: 'Souběh se smazáním účtu',
          activityId: activity.id,
          localityId: locality.id,
          lat: locality.lat,
          lng: locality.lng,
          address: 'Testovací 1',
          startsAt: new Date(Date.now() + 3 * DAY_MS).toISOString(),
          minParticipants: 1,
          maxParticipants: 1,
          approvalMode: 'open',
        });
        expectStatus('create event', created, 201);
        const raceId = String(field(created.json, 'id') ?? '');
        const path = `/api/events/${raceId}`;
        expectStatus(
          'join',
          await participant.request('POST', `${path}/participation`, {}),
          200,
        );
        const leaver = waiters[0];
        expectStatus(
          'wait for a place',
          await leaver.request('POST', `${path}/waitlist`),
          200,
        );
        /** How many transactions wait for a row lock on an event right now. */
        const waitingForEvent = async (): Promise<number> => {
          const [row] = await prisma.$queryRaw<{ count: number }[]>`
            SELECT count(*)::int AS count FROM pg_stat_activity
            WHERE datname = current_database() AND wait_event_type = 'Lock'
              AND query LIKE '%FROM "event" WHERE%FOR UPDATE%'`;
          return row?.count ?? 0;
        };
        const untilWaiting = async (count: number): Promise<void> => {
          for (let attempt = 0; attempt < 60; attempt++) {
            if ((await waitingForEvent()) >= count) return;
            await new Promise((resolve) => setTimeout(resolve, 50));
          }
          throw new StepFailed(
            `${count} requests must wait for the event's lock`,
          );
        };
        // the event is held until both wait for it, the one giving the place away first
        const requests = await prisma.$transaction(
          async (tx) => {
            await tx.$executeRaw`SELECT 1 FROM "event" WHERE "id" = ${raceId} FOR UPDATE`;
            const leaving = participant.request(
              'DELETE',
              `${path}/participation`,
            );
            await untilWaiting(1);
            const deleting = leaver.request('DELETE', '/api/me', {
              password: PASSWORD,
            });
            await untilWaiting(2);
            return [leaving, deleting];
          },
          { timeout: 10_000 },
        );
        const [left, deleted] = await Promise.all(requests);
        expectStatus('leave the event', left, 200);
        expectStatus('delete account', deleted, 204);
        const [approved, waiting] = await Promise.all([
          prisma.participation.count({
            where: { eventId: raceId, status: 'approved' },
          }),
          prisma.eventWaitlist.count({ where: { eventId: raceId } }),
        ]);
        if (approved !== 0 || waiting !== 0) {
          throw new StepFailed(
            `expected an empty event, got ${approved} approved and ${waiting} waiting`,
          );
        }
      },
    );

    let guardedGroupId = '';
    await step(
      'two admins leaving at once: the group keeps one (B-054, #594 BE-1)',
      async () => {
        for (let round = 1; round <= RACE_ROUNDS; round++) {
          const created = await organizer.request('POST', '/api/groups', {
            name: `Souběh správců ${round} ${run}`,
            activityId: activity.id,
            localityId: locality.id,
            type: 'public',
          });
          expectStatus('create group', created, 201);
          const groupId = String(field(created.json, 'id') ?? '');
          guardedGroupId ||= groupId;
          const joined = await latecomer.request(
            'POST',
            `/api/groups/${groupId}/join`,
            {},
          );
          expectStatus('join group', joined, 200);
          // the API never makes a second admin (#466 hands the group over), but groups from
          // before it and the seed have two; the race is theirs, so the setup goes straight in
          await prisma.groupMember.updateMany({
            where: { groupId, userId: latecomerId },
            data: { role: 'admin' },
          });
          const leaves = await Promise.all(
            [organizer, latecomer].map((client) =>
              client.request('POST', `/api/groups/${groupId}/leave`),
            ),
          );
          const refused = leaves.find(({ status }) => status === 409);
          if (
            statusesOf(leaves) !== '204,409' ||
            !JSON.stringify(refused?.json).includes('LAST_ADMIN')
          ) {
            throw new StepFailed(
              `round ${round}: expected one 204 and one 409 LAST_ADMIN, got ${JSON.stringify(leaves.map(({ status, json }) => ({ status, json })))}`,
            );
          }
          const admins = await prisma.groupMember.count({
            where: { groupId, role: 'admin', status: 'active' },
          });
          if (admins !== 1) {
            throw new StepFailed(
              `round ${round}: expected 1 active admin, the database has ${admins}`,
            );
          }
        }
      },
    );

    await step(
      "a stranger is refused over HTTP (403): someone else's event and group",
      async () => {
        // latecomer is neither the organizer nor a participant of the main event; participant
        // is no member of the group, whoever of the two admins stayed in it
        const refusals: [string, Client, string, string, unknown?][] = [
          [
            'participants',
            latecomer,
            'GET',
            `/api/events/${eventId}/participants`,
          ],
          [
            'approve',
            latecomer,
            'POST',
            `/api/events/${eventId}/participants/approve`,
            { userIds: [latecomerId] },
          ],
          [
            'cancel',
            latecomer,
            'POST',
            `/api/events/${eventId}/cancel`,
            { reason: 'Cizí zrušení.' },
          ],
          [
            'group members',
            participant,
            'GET',
            `/api/groups/${guardedGroupId}/members`,
          ],
        ];
        for (const [label, client, method, path, body] of refusals) {
          expectStatus(label, await client.request(method, path, body), 403);
        }
        const detail = await organizer.request('GET', `/api/events/${eventId}`);
        expectStatus('detail after the refusals', detail, 200);
        if (field(detail.json, 'status') !== 'published') {
          throw new StepFailed(
            `a refused stranger changed the event: ${JSON.stringify(field(detail.json, 'status'))}`,
          );
        }
      },
    );

    await step(
      'an admin deletes the account while the other admin leaves: the group is never left without one',
      async () => {
        for (let round = 1; round <= RACE_ROUNDS; round++) {
          const leaver = user(`leaver${round}`);
          await signUpAndVerify(
            leaver,
            'Lenka Odcházející',
            config.frontendUrl,
          );
          const created = await organizer.request('POST', '/api/groups', {
            name: `Souběh smazání ${round} ${run}`,
            activityId: activity.id,
            localityId: locality.id,
            type: 'public',
          });
          expectStatus('create group', created, 201);
          const groupId = String(field(created.json, 'id') ?? '');
          expectStatus(
            'join group',
            await leaver.request('POST', `/api/groups/${groupId}/join`, {}),
            200,
          );
          // a second admin as in the race above: the API itself never makes one
          await prisma.groupMember.updateMany({
            where: { groupId, user: { email: leaver.email } },
            data: { role: 'admin' },
          });
          // deleting checks the password first, so left alone the two never meet: the group is
          // held until both wait for its lock
          const { waiting, requests } = await prisma.$transaction(
            async (tx) => {
              await tx.$executeRaw`SELECT 1 FROM "group" WHERE "id" = ${groupId} FOR UPDATE`;
              const requests = [
                leaver.request('DELETE', '/api/me', { password: PASSWORD }),
                organizer.request('POST', `/api/groups/${groupId}/leave`),
              ];
              let waiting = 0;
              for (let attempt = 0; attempt < 60 && waiting < 2; attempt++) {
                await new Promise((resolve) => setTimeout(resolve, 50));
                waiting = await waitingForGroup();
              }
              return { waiting, requests };
            },
            { timeout: 10_000 },
          );
          const [deleted, left] = await Promise.all(requests);
          if (waiting !== 2) {
            throw new StepFailed(
              `round ${round}: both must wait for the group's lock, ${waiting} did`,
            );
          }
          expectStatus(`round ${round}: delete account`, deleted, 204);
          if (left.status !== 204 && left.status !== 409) {
            throw new StepFailed(
              `round ${round}: leaving answered ${left.status} ${JSON.stringify(left.json)}`,
            );
          }
          const group = await prisma.group.findUniqueOrThrow({
            where: { id: groupId },
            select: {
              status: true,
              _count: {
                select: {
                  members: { where: { role: 'admin', status: 'active' } },
                },
              },
            },
          });
          if (group.status === 'active' && group._count.members === 0) {
            throw new StepFailed(
              `round ${round}: the group is active without an admin (leave ${left.status})`,
            );
          }
        }
      },
    );

    await step(
      'a group is restored while the organizer of its event is unblocked: the event is public again',
      async () => {
        const superadmin = user('superadmin');
        const restored = user('restored');
        await signUpAndVerify(superadmin, 'Sára Správní', config.frontendUrl);
        await signUpAndVerify(restored, 'Radek Vrácený', config.frontendUrl);
        await prisma.user.update({
          where: { email: superadmin.email },
          data: { role: 'admin' },
        });
        const restoredId = await idOf(restored);
        // all created first: a block signs the organizer out
        const rounds: { groupId: string; eventId: string }[] = [];
        for (let round = 1; round <= RACE_ROUNDS; round++) {
          const group = await restored.request('POST', '/api/groups', {
            name: `Souběh obnovení ${round} ${run}`,
            activityId: activity.id,
            localityId: locality.id,
            type: 'public',
          });
          expectStatus('create group', group, 201);
          const groupId = String(field(group.json, 'id') ?? '');
          const event = await restored.request('POST', '/api/events', {
            title: `Souběh obnovení ${round}`,
            groupId,
            activityId: activity.id,
            localityId: locality.id,
            lat: locality.lat,
            lng: locality.lng,
            address: 'Testovací 1',
            startsAt: new Date(Date.now() + 5 * DAY_MS).toISOString(),
            minParticipants: 1,
            maxParticipants: 5,
            approvalMode: 'open',
          });
          expectStatus('create event', event, 201);
          rounds.push({
            groupId,
            eventId: String(field(event.json, 'id') ?? ''),
          });
        }
        for (const [
          index,
          { groupId, eventId: hiddenId },
        ] of rounds.entries()) {
          const round = index + 1;
          expectStatus(
            'hide group',
            await superadmin.request(
              'POST',
              `/api/admin/groups/${groupId}/hide`,
              { reason: 'Test souběhu' },
            ),
            204,
          );
          expectStatus(
            'block organizer',
            await superadmin.request(
              'POST',
              `/api/admin/users/${restoredId}/block`,
              {
                reason: 'Test souběhu',
                reasonKind: 'spam',
                upcoming: 'deactivate',
              },
            ),
            204,
          );
          const [unhidden, unblocked] = await Promise.all([
            superadmin.request('POST', `/api/admin/groups/${groupId}/unhide`),
            superadmin.request(
              'POST',
              `/api/admin/users/${restoredId}/unblock`,
            ),
          ]);
          expectStatus(`round ${round}: restore group`, unhidden, 204);
          expectStatus(`round ${round}: unblock`, unblocked, 204);
          const event = await prisma.event.findUniqueOrThrow({
            where: { id: hiddenId },
            select: { status: true },
          });
          if (event.status !== 'published') {
            throw new StepFailed(
              `round ${round}: nothing holds the event any more, yet it is ${event.status}`,
            );
          }
        }
      },
    );

    await step(
      'two toppings at once with one left: exactly one is used',
      async () => {
        if (!config.premiumEnabled) {
          // CI runs it with PREMIUM_ENABLED=true; the dev .env may have it off
          if (process.env.CI) {
            throw new StepFailed('PREMIUM_ENABLED is off');
          }
          console.log('skip toppings: PREMIUM_ENABLED is off');
          return;
        }
        const organizerId = await idOf(organizer);
        // the free ones go before the bought ones: used up first, long over
        await prisma.topping.createMany({
          data: Array.from({ length: STARTER_TOPPINGS }, () => ({
            userId: organizerId,
            eventId,
            source: 'starter' as const,
            startsAt: new Date(Date.now() - 4 * DAY_MS),
            endsAt: new Date(Date.now() - DAY_MS),
          })),
        });
        for (let round = 1; round <= RACE_ROUNDS; round++) {
          const events: string[] = [];
          for (const n of [1, 2]) {
            const created = await organizer.request('POST', '/api/events', {
              title: `Souběh o topování ${round}.${n}`,
              activityId: activity.id,
              localityId: locality.id,
              lat: locality.lat,
              lng: locality.lng,
              address: 'Testovací 1',
              startsAt: new Date(Date.now() + 5 * DAY_MS).toISOString(),
              minParticipants: 1,
              maxParticipants: 5,
              approvalMode: 'open',
            });
            expectStatus('create event', created, 201);
            events.push(String(field(created.json, 'id') ?? ''));
          }
          // one bought topping: a confirmed payment, as the test card leaves it
          await prisma.payment.create({
            data: {
              userId: organizerId,
              type: 'promotion',
              amount: PRICES.topping,
              status: 'confirmed',
              confirmedAt: new Date(),
            },
          });
          const tops = await Promise.all(
            events.map((id) =>
              organizer.request('POST', `/api/events/${id}/topping`),
            ),
          );
          const refused = tops.find(({ status }) => status === 402);
          if (
            statusesOf(tops) !== '200,402' ||
            !JSON.stringify(refused?.json).includes('NO_TOPPINGS')
          ) {
            throw new StepFailed(
              `round ${round}: expected one 200 and one 402 NO_TOPPINGS, got ${JSON.stringify(tops.map(({ status, json }) => ({ status, json })))}`,
            );
          }
          const used = await prisma.topping.count({
            where: {
              userId: organizerId,
              source: 'purchased',
              refundedAt: null,
            },
          });
          if (used !== round) {
            throw new StepFailed(
              `round ${round}: expected ${round} bought toppings used, the database has ${used}`,
            );
          }
        }
      },
    );

    await step(
      'two members-only events at once with one free left: exactly one is founded',
      async () => {
        if (!config.premiumEnabled) {
          console.log('skip members-only events: PREMIUM_ENABLED is off');
          return;
        }
        // two groups: in one the group's own lock would already put them in a row
        const groupIds: string[] = [];
        for (const n of [1, 2]) {
          const created = await latecomer.request('POST', '/api/groups', {
            name: `Souběh jen pro členy ${n} ${run}`,
            activityId: activity.id,
            localityId: locality.id,
            type: 'public',
          });
          expectStatus('create group', created, 201);
          groupIds.push(String(field(created.json, 'id') ?? ''));
        }
        await prisma.user.update({
          where: { id: latecomerId },
          data: { starterMembersOnlyUsed: STARTER_MEMBERS_ONLY_EVENTS - 1 },
        });
        const founded = await Promise.all(
          groupIds.map((groupId) =>
            latecomer.request('POST', '/api/events', {
              title: 'Souběh jen pro členy',
              activityId: activity.id,
              localityId: locality.id,
              lat: locality.lat,
              lng: locality.lng,
              address: 'Testovací 1',
              startsAt: new Date(Date.now() + 5 * DAY_MS).toISOString(),
              minParticipants: 1,
              maxParticipants: 5,
              approvalMode: 'open',
              groupId,
              visibility: 'members',
            }),
          ),
        );
        const refused = founded.find(({ status }) => status === 402);
        if (
          statusesOf(founded) !== '201,402' ||
          !JSON.stringify(refused?.json).includes('PLUS_REQUIRED')
        ) {
          throw new StepFailed(
            `expected one 201 and one 402 PLUS_REQUIRED, got ${JSON.stringify(founded.map(({ status, json }) => ({ status, json })))}`,
          );
        }
        const { starterMembersOnlyUsed } = await prisma.user.findUniqueOrThrow({
          where: { id: latecomerId },
          select: { starterMembersOnlyUsed: true },
        });
        if (starterMembersOnlyUsed !== STARTER_MEMBERS_ONLY_EVENTS) {
          throw new StepFailed(
            `expected ${STARTER_MEMBERS_ONLY_EVENTS} free ones used, the database has ${starterMembersOnlyUsed}`,
          );
        }
      },
    );

    await step(
      'organizer cancels the event and the participant sees it',
      async () => {
        const cancelled = await organizer.request(
          'POST',
          `/api/events/${eventId}/cancel`,
          {
            reason: 'Test hlavního toku končí.',
          },
        );
        expectStatus('cancel', cancelled, 200);
        const detail = await participant.request(
          'GET',
          `/api/events/${eventId}`,
        );
        expectStatus('detail after cancelling', detail, 200);
        if (field(detail.json, 'status') !== 'cancelled') {
          throw new StepFailed(
            `expected cancelled, got ${JSON.stringify(field(detail.json, 'status'))}`,
          );
        }
      },
    );

    console.log('Main flow passed.');
  } finally {
    await app.close();
  }
};

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
