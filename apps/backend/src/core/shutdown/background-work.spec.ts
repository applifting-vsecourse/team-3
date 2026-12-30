import { Logger } from '@nestjs/common';
import { BackgroundWork, DRAIN_TIMEOUT_MS } from './background-work';

describe('BackgroundWork', () => {
  it('runs the work after the caller has returned', async () => {
    const work = new BackgroundWork();
    const order: string[] = [];
    work.run(async () => {
      order.push('work');
    });
    order.push('caller');
    await work.drain();
    expect(order).toEqual(['caller', 'work']);
  });

  it('drains the work started before and during the drain', async () => {
    const work = new BackgroundWork();
    const done: number[] = [];
    work.run(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      done.push(1);
      work.run(async () => {
        done.push(2);
      });
    });
    await work.drain();
    expect(done).toEqual([1, 2]);
  });

  it('stops waiting after the timeout', async () => {
    const work = new BackgroundWork();
    work.run(() => new Promise<void>(() => undefined));
    const started = Date.now();
    await work.drain(30);
    expect(Date.now() - started).toBeLessThan(1_000);
  });

  it('logs failed work by its kind, never the message, and goes on', async () => {
    const error = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const work = new BackgroundWork();
    work.run(() => Promise.reject(new TypeError('eva@example.com refused')));
    await expect(work.drain()).resolves.toBeUndefined();
    expect(error).toHaveBeenCalledWith('Background task failed: TypeError');
    error.mockRestore();
  });

  it('counts the time since the shutdown began, not since the drain', async () => {
    const work = new BackgroundWork();
    work.run(() => new Promise<void>(() => undefined));
    const start = Date.now();
    const clock = jest.spyOn(Date, 'now').mockReturnValue(start);
    work.onModuleDestroy();
    // closing the server took nearly all of it
    clock.mockReturnValue(start + DRAIN_TIMEOUT_MS - 20);
    await work.drain();
    clock.mockRestore();
    expect(Date.now() - start).toBeLessThan(1_000);
  });

  it('a shutdown waits for a started step of a batch and starts no other', async () => {
    const work = new BackgroundWork();
    const done: string[] = [];
    const first = work.step(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      done.push('first');
      return 'sent';
    });
    work.onModuleDestroy();
    await expect(
      work.step(async () => {
        done.push('second');
      }),
    ).resolves.toBeNull();
    await work.drain();
    expect(done).toEqual(['first']);
    await expect(first).resolves.toBe('sent');
  });

  it('a failed step fails its caller, not the shutdown', async () => {
    const work = new BackgroundWork();
    const step = work.step(() => Promise.reject(new Error('no')));
    await expect(step).rejects.toThrow('no');
    await expect(work.drain()).resolves.toBeUndefined();
  });

  it('resolves at once with nothing running', async () => {
    await expect(new BackgroundWork().drain(10)).resolves.toBeUndefined();
  });
});
