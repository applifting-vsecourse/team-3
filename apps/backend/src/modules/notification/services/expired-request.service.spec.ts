import { BackgroundWork } from '@/core/shutdown/background-work';
import { EventNotification } from '@/modules/notification/domain/notification';
import { ExpiredRequestRepository } from '@/modules/notification/repositories/expired-request.repository';
import { Logger } from '@nestjs/common';
import { mock } from 'jest-mock-extended';
import { ExpiredRequestService } from './expired-request.service';
import { NotificationService } from './notification.service';

type Log = { sent: boolean; claimedBy: string | null; attempts: number };

/**
 * The repository over an in-memory send log with the semantics of
 * `notification-log.ts`: a claim succeeds once per key until released,
 * nothing is claimed again once sent or after three attempts.
 */
const setup = (
  due = [{ eventId: 'e1', userIds: ['u1', 'u2'] }],
): {
  repository: ReturnType<typeof mock<ExpiredRequestRepository>>;
  notifications: ReturnType<typeof mock<NotificationService>>;
  service: ExpiredRequestService;
  log: Map<string, Log>;
} => {
  const log = new Map<string, Log>();
  const repository = mock<ExpiredRequestRepository>();
  let token = 0;
  repository.findDue.mockImplementation(() =>
    Promise.resolve(
      due
        .map(({ eventId, userIds }) => ({
          eventId,
          userIds: userIds.filter((userId) => {
            const row = log.get(`request-expired:${eventId}:${userId}`);
            return !row || (!row.sent && !row.claimedBy && row.attempts < 3);
          }),
        }))
        .filter(({ userIds }) => userIds.length),
    ),
  );
  repository.claim.mockImplementation((eventId, userId) => {
    const key = `request-expired:${eventId}:${userId}`;
    const row = log.get(key) ?? { sent: false, claimedBy: null, attempts: 0 };
    log.set(key, row);
    if (row.sent || row.claimedBy || row.attempts >= 3) {
      return Promise.resolve(null);
    }
    row.claimedBy = `t${++token}`;
    row.attempts++;
    return Promise.resolve(row.claimedBy);
  });
  repository.markSent.mockImplementation((key, claimToken) => {
    const row = log.get(key)!;
    if (row.claimedBy !== claimToken) throw new Error('claim lost');
    Object.assign(row, { sent: true, claimedBy: null });
    return Promise.resolve();
  });
  repository.release.mockImplementation((key, claimToken) => {
    const row = log.get(key)!;
    if (row.claimedBy === claimToken) row.claimedBy = null;
    return Promise.resolve();
  });
  repository.isDue.mockResolvedValue(true);
  repository.hasInApp.mockResolvedValue(false);
  const notifications = mock<NotificationService>();
  notifications.deliverOrThrow.mockResolvedValue(true);
  return {
    repository,
    notifications,
    service: new ExpiredRequestService(
      repository,
      notifications,
      new BackgroundWork(),
    ),
    log,
  };
};

const expired = (userId: string): EventNotification => ({
  type: 'request-decided',
  eventId: 'e1',
  userIds: [userId],
  outcome: 'expired',
});

// #465: each applicant waiting when the event started hears it once (review #506)
describe('ExpiredRequestService.run', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it('delivers an „expired“ request-decided to each applicant and logs it sent', async () => {
    const { notifications, service, log } = setup();

    await service.run();

    expect(notifications.deliverOrThrow.mock.calls).toEqual([
      [expired('u1'), { inApp: true }],
      [expired('u2'), { inApp: true }],
    ]);
    expect(log.get('request-expired:e1:u1')).toMatchObject({ sent: true });
    expect(log.get('request-expired:e1:u2')).toMatchObject({ sent: true });
  });

  it('a deploy during the batch: the delivery on its way is logged, the rest goes after the next start', async () => {
    const { repository, notifications, service, log } = setup();
    const background = new BackgroundWork();
    notifications.deliverOrThrow.mockImplementationOnce(async () => {
      background.onModuleDestroy();
      return true;
    });

    await new ExpiredRequestService(
      repository,
      notifications,
      background,
    ).run();
    expect(log.get('request-expired:e1:u1')).toMatchObject({ sent: true });
    expect(log.has('request-expired:e1:u2')).toBe(false);

    await service.run();
    expect(log.get('request-expired:e1:u2')).toMatchObject({ sent: true });
  });

  it('never twice: not on the next tick, nor from a second instance', async () => {
    const { repository, notifications, log } = setup();
    const first = new ExpiredRequestService(
      repository,
      notifications,
      new BackgroundWork(),
    );
    const second = new ExpiredRequestService(
      repository,
      notifications,
      new BackgroundWork(),
    );

    await Promise.all([first.run(), second.run()]);
    await first.run();

    expect(notifications.deliverOrThrow).toHaveBeenCalledTimes(2);
    expect([...log.values()].every(({ sent }) => sent)).toBe(true);
  });

  it('a failed delivery releases the claim and is retried, without a second upozornění', async () => {
    const { repository, notifications, service, log } = setup([
      { eventId: 'e1', userIds: ['u1'] },
    ]);
    // the upozornění was written, the e-mail failed
    notifications.deliverOrThrow.mockRejectedValueOnce(new Error('smtp'));

    await service.run();
    expect(log.get('request-expired:e1:u1')).toEqual({
      sent: false,
      claimedBy: null,
      attempts: 1,
    });

    repository.hasInApp.mockResolvedValue(true);
    await service.run();
    expect(notifications.deliverOrThrow).toHaveBeenLastCalledWith(
      expired('u1'),
      { inApp: false },
    );
    expect(log.get('request-expired:e1:u1')).toMatchObject({ sent: true });
  });

  it('a delivery failing every time stops after three attempts', async () => {
    const { notifications, service } = setup([
      { eventId: 'e1', userIds: ['u1'] },
    ]);
    notifications.deliverOrThrow.mockRejectedValue(new Error('db down'));

    for (let tick = 0; tick < 5; tick++) await service.run();

    expect(notifications.deliverOrThrow).toHaveBeenCalledTimes(3);
  });

  it('keeps the claim when the e-mail went but logging it failed', async () => {
    const { repository, service, log } = setup([
      { eventId: 'e1', userIds: ['u1'] },
    ]);
    repository.markSent.mockRejectedValueOnce(new Error('db down'));

    await service.run();

    expect(repository.release).not.toHaveBeenCalled();
    expect(log.get('request-expired:e1:u1')?.claimedBy).not.toBeNull();
  });

  it('releases without telling anyone when the request is no longer waiting, or nobody can be told', async () => {
    const { repository, notifications, service } = setup();
    repository.isDue.mockResolvedValueOnce(false);
    notifications.deliverOrThrow.mockResolvedValueOnce(false);

    await service.run();

    expect(notifications.deliverOrThrow).toHaveBeenCalledTimes(1);
    expect(repository.release).toHaveBeenCalledTimes(2);
    expect(repository.markSent).not.toHaveBeenCalled();
  });

  it('a failed lookup is logged and retried on the next tick, never thrown', async () => {
    const { repository, notifications, service } = setup();
    repository.findDue.mockRejectedValue(new Error('db down'));

    await expect(service.run()).resolves.toBeUndefined();
    expect(notifications.deliverOrThrow).not.toHaveBeenCalled();
  });

  it('a run already going is not started twice', async () => {
    const { repository, service } = setup();
    let release = (): void => {};
    repository.findDue.mockReturnValue(
      new Promise((resolve) => {
        release = (): void => resolve([]);
      }),
    );

    const first = service.run();
    await service.run();
    release();
    await first;
    expect(repository.findDue).toHaveBeenCalledTimes(1);
  });
});
