import { NotificationCleanupRepository } from '@/modules/notification/repositories/notification-cleanup.repository';
import { Logger } from '@nestjs/common';
import { mock } from 'jest-mock-extended';
import { NotificationCleanupService } from './notification-cleanup.service';

describe('NotificationCleanupService (#399)', () => {
  afterEach(() => jest.restoreAllMocks());

  it('deletes the stale ones and logs how many', async () => {
    const repository = mock<NotificationCleanupRepository>();
    repository.deleteStale.mockResolvedValue(3);
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();

    await new NotificationCleanupService(repository).run();

    expect(repository.deleteStale).toHaveBeenCalledWith(expect.any(Date));
    expect(log).toHaveBeenCalledWith(expect.stringContaining('3'));
  });

  it('logs nothing when there was nothing to delete', async () => {
    const repository = mock<NotificationCleanupRepository>();
    repository.deleteStale.mockResolvedValue(0);
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();

    await new NotificationCleanupService(repository).run();

    expect(log).not.toHaveBeenCalled();
  });

  it('a failure is only a warning, the next night tries again', async () => {
    const repository = mock<NotificationCleanupRepository>();
    repository.deleteStale.mockRejectedValueOnce(new Error('db down'));
    repository.deleteStale.mockResolvedValueOnce(1);
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    const service = new NotificationCleanupService(repository);

    await expect(service.run()).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).not.toContain('db down');

    await service.run();
    expect(repository.deleteStale).toHaveBeenCalledTimes(2);
  });

  it('does not overlap with itself', async () => {
    const repository = mock<NotificationCleanupRepository>();
    let release: (n: number) => void = () => undefined;
    repository.deleteStale.mockReturnValue(
      new Promise<number>((resolve) => (release = resolve)),
    );
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    const service = new NotificationCleanupService(repository);

    const first = service.run();
    await service.run();
    release(0);
    await first;

    expect(repository.deleteStale).toHaveBeenCalledTimes(1);
  });
});
