import { Injectable, Logger } from '@nestjs/common';

/**
 * Docker sends SIGKILL 10 s after SIGTERM; what hasn't finished by then is
 * lost anyway, and the database has to be closed before that.
 */
export const DRAIN_TIMEOUT_MS = 8_000;

/**
 * Work started after a request has answered (the immediate notifications) and
 * still writing to the database. Prisma waits for it before disconnecting, so a
 * deploy doesn't drop it: docs/adr/0003-dorucovani-upozorneni.md. Prisma owns
 * the wait because Nest's order of shutdown hooks follows the depth of the
 * module graph, which no module controls.
 */
@Injectable()
export class BackgroundWork {
  private readonly logger = new Logger(BackgroundWork.name);
  private readonly running = new Set<Promise<void>>();

  /** Starts `work` on the next turn of the event loop; it must not reject. */
  run(work: () => Promise<void>): void {
    const task = new Promise<void>((resolve) => setImmediate(resolve))
      .then(work)
      .finally(() => this.running.delete(task));
    this.running.add(task);
  }

  /** Resolves once nothing runs, or after `timeoutMs`, whichever comes first. */
  async drain(timeoutMs = DRAIN_TIMEOUT_MS): Promise<void> {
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
}
