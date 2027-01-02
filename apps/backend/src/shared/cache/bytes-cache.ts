/** What was made for a key; `keep: false` for a makeshift one, which the next request makes anew. */
export type Made = { bytes: Buffer; keep: boolean };
/** `waited`: it was made just now, so what the caller checked before asking may have changed. */
export type Served = Made & { waited: boolean };

type Entry = { bytes: Buffer; expiresAt: number };

/**
 * A small in-memory cache of finished files, bounded by their number, their bytes and their age.
 * Requests that come while a key is being made wait for that one. A failure isn't kept: whoever
 * waited gets it, the next request tries again.
 *
 * It knows nothing of who may see a file: the caller decides that before asking for it.
 */
export class BytesCache {
  /** In the order of their last use, the least recent first. */
  private readonly entries = new Map<string, Entry>();
  private readonly pending = new Map<string, Promise<Made>>();
  private bytes = 0;

  constructor(
    private readonly limits: {
      maxEntries: number;
      maxBytes: number;
      ttlMs: number;
    },
  ) {}

  get size(): { entries: number; bytes: number } {
    return { entries: this.entries.size, bytes: this.bytes };
  }

  async getOrMake(key: string, make: () => Promise<Made>): Promise<Served> {
    const hit = this.entries.get(key);
    if (hit && hit.expiresAt > Date.now()) {
      this.entries.delete(key);
      this.entries.set(key, hit);
      return { bytes: hit.bytes, keep: true, waited: false };
    }
    const running = this.pending.get(key);
    if (running) return { ...(await running), waited: true };

    const making = this.make(key, make);
    this.pending.set(key, making);
    try {
      return { ...(await making), waited: true };
    } finally {
      this.pending.delete(key);
    }
  }

  delete(key: string): void {
    const entry = this.entries.get(key);
    if (!entry) return;
    this.entries.delete(key);
    this.bytes -= entry.bytes.length;
  }

  private async make(key: string, make: () => Promise<Made>): Promise<Made> {
    const made = await make();
    if (made.keep) this.store(key, made.bytes);
    return made;
  }

  private store(key: string, bytes: Buffer): void {
    const now = Date.now();
    this.delete(key);
    for (const [other, entry] of this.entries) {
      if (entry.expiresAt <= now) this.delete(other);
    }
    // one that can't fit would only push the others out
    if (bytes.length > this.limits.maxBytes) return;
    this.entries.set(key, { bytes, expiresAt: now + this.limits.ttlMs });
    this.bytes += bytes.length;
    for (const oldest of this.entries.keys()) {
      if (
        this.entries.size <= this.limits.maxEntries &&
        this.bytes <= this.limits.maxBytes
      ) {
        break;
      }
      this.delete(oldest);
    }
  }
}
