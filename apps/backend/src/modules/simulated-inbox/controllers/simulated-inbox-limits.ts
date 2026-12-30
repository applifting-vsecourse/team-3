import { BoundedWindowCounter } from '@/shared/rate-limit/bounded-window-counter';
import { Injectable } from '@nestjs/common';

export const SIMULATED_INBOX_WINDOW_MS = 10 * 60 * 1000;
/** Failed looks per address in the window: far too few for guessing. */
export const SIMULATED_INBOX_ADDRESS_LIMIT = 20;
/** Failed looks per IP in the window, against trying one password on many addresses. */
export const SIMULATED_INBOX_IP_LIMIT = 100;
/** Keys each counter keeps at most; a full counter refuses new ones. */
export const SIMULATED_INBOX_MAX_KEYS = 10_000;

/** The key of an address: BetterAuth keeps e-mails lower-cased. */
export const inboxAddress = (email: string): string =>
  email.trim().toLowerCase();

/**
 * The simulated inbox's limits (#236), shared by the guard, which checks them
 * before anything else, and the controller, which knows how the look ended.
 * Only the failed looks (401) count, per address and per IP (QA-A262, OWASP: limit failed
 * attempts): a whole class opening its inboxes again and again behind one NAT never locks
 * anybody out, a stranger guessing passwords does. A successful look forgets its address's
 * failures. Per address rather
 * than only per IP: a whole classroom on one Wi-Fi is one IP (see
 * shared/auth/config/rate-limit.ts). In memory and bounded, like the inbox itself.
 */
@Injectable()
export class SimulatedInboxLimits {
  private readonly failuresPerAddress = new BoundedWindowCounter({
    limit: SIMULATED_INBOX_ADDRESS_LIMIT,
    windowMs: SIMULATED_INBOX_WINDOW_MS,
    maxKeys: SIMULATED_INBOX_MAX_KEYS,
  });
  private readonly perIp = new BoundedWindowCounter({
    limit: SIMULATED_INBOX_IP_LIMIT,
    windowMs: SIMULATED_INBOX_WINDOW_MS,
    maxKeys: SIMULATED_INBOX_MAX_KEYS,
  });

  /** Too many failed looks from the IP (or no room to count them). */
  isIpLocked(ip: string): boolean {
    return this.perIp.isRefused(ip);
  }

  /** Too many failed looks at the address (or no room to count them). */
  isAddressLocked(address: string): boolean {
    return this.failuresPerAddress.isRefused(address);
  }

  recordFailure(address: string, ip: string): void {
    this.failuresPerAddress.hit(address);
    this.perIp.hit(ip);
  }

  recordSuccess(address: string): void {
    this.failuresPerAddress.reset(address);
  }

  /** For tests: how many keys the counters hold. */
  get trackedKeys(): { addresses: number; ips: number } {
    return { addresses: this.failuresPerAddress.size, ips: this.perIp.size };
  }
}
