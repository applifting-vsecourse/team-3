import {
  BeforeApplicationShutdown,
  Injectable,
  Logger,
  OnModuleDestroy,
} from '@nestjs/common';

/**
 * Docker sends SIGKILL 10 s after SIGTERM; what hasn't finished by then is
 * lost anyway, and the database has to be closed before that.
 */
export const DRAIN_TIMEOUT_MS = 8_000;

/**
 * Work a request starts and doesn't wait for (the immediate notifications, the
 * e-mails of a block or a payment), still using the database. A deploy waits for it twice, within
 * one limit: here before the HTTP server closes, and in Prisma before disconnecting, for what the
 * last requests started (docs/adr/0003-dorucovani-upozorneni.md). Prisma owns the second wait
 * because Nest's order of shutdown hooks follows the depth of the module graph, which no module
 * controls.
 */
@Injectable()
export class BackgroundWork
  implements OnModuleDestroy, BeforeApplicationShutdown
{
  private readonly logger = new Logger(BackgroundWork.name);
  private readonly running = new Set<Promise<void>>();
  private deadline: number | null = null;

  /** Before the HTTP server closes: the time that takes counts into the limit too. */
  onModuleDestroy(): void {
    this.deadline = Date.now() + DRAIN_TIMEOUT_MS;
  }

  /**
   * The server still answers while this waits: the proxy may send requests here until the
   * container ends, and to a closed port each would fail.
   */
  async beforeApplicationShutdown(): Promise<void> {
    await this.drain();
  }

  /**
   * Starts `work` on the next turn of the event loop. A failure is only logged,
   * by its kind (the message could carry an address): nobody waits for it, and
   * an unhandled rejection would end the process.
   */
  run(work: () => Promise<void>): void {
    const task = new Promise<void>((resolve) => setImmediate(resolve))
      .then(work)
      .catch((error: unknown) => {
        this.logger.error(
          `Background task failed: ${error instanceof Error ? error.name : 'unknown error'}`,
        );
      })
      .finally(() => this.running.delete(task));
    this.running.add(task);
  }

  /**
   * One step of a scheduled batch that a shutdown must not cut in half (an e-mail and the note
   * that it went): a started one is waited for, and once the shutdown began none is started.
   * Null then; the batch after the next start picks up the rest.
   */
  async step<T>(work: () => Promise<T>): Promise<T | null> {
    if (this.deadline !== null) return null;
    const task = work();
    const settled: Promise<void> = task
      .then(
        () => undefined,
        () => undefined,
      )
      .finally(() => this.running.delete(settled));
    this.running.add(settled);
    return task;
  }

  /** Resolves once nothing runs, or when the time is up, whichever comes first. */
  async drain(timeoutMs = this.timeLeft()): Promise<void> {
    let timer: NodeJS.Timeout | undefined;
    const timedOut = new Promise<'timeout'>((resolve) => {
      timer = setTimeout(() => resolve('timeout'), timeoutMs);
    });
    try {
      // work started while draining is waited for too
      while (this.running.size > 0) {
        const result = await Promise.race([
          Promise.allSettled([...this.running]),
          timedOut,
        ]);
        if (result === 'timeout') {
          this.logger.warn(
            `Shutdown: ${this.running.size} background task(s) unfinished`,
          );
          return;
        }
      }
    } finally {
      clearTimeout(timer);
    }
  }

  private timeLeft(): number {
    return this.deadline === null
      ? DRAIN_TIMEOUT_MS
      : Math.max(0, this.deadline - Date.now());
  }
}
