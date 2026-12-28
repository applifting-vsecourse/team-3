import { Logger } from '@nestjs/common';
import { BackgroundWork } from './background-work';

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

  it('resolves at once with nothing running', async () => {
    await expect(new BackgroundWork().drain(10)).resolves.toBeUndefined();
  });
});
