/**
 * Blocking a user (PO 26. 11., B-063): „Čekal bych, že jako superadmin se můžu již v profilu
 * uživatele rozhodnout a buttonem toho uživatele zablokovat.“ A blocked user can't sign in
 * to anything that needs a verified account (`VerifiedUserGuard`: 403 USER_BLOCKED), their
 * sessions end and their profile is gone for others; the superadmin can unblock them.
 */
export type BlockState = {
  role: string;
  blockedAt: Date | null;
  isSelf: boolean;
};

export type UserModerationRefusal =
  | 'CANNOT_BLOCK_SELF'
  | 'CANNOT_BLOCK_ADMIN'
  | 'USER_ALREADY_BLOCKED'
  | 'USER_NOT_BLOCKED';

export type UserModerationDecision =
  { ok: true } | { ok: false; refusal: UserModerationRefusal };

/** Not oneself, not another superadmin, not twice. */
export function decideBlock(state: BlockState): UserModerationDecision {
  if (state.isSelf) return { ok: false, refusal: 'CANNOT_BLOCK_SELF' };
  if (state.role === 'admin') {
    return { ok: false, refusal: 'CANNOT_BLOCK_ADMIN' };
  }
  if (state.blockedAt) return { ok: false, refusal: 'USER_ALREADY_BLOCKED' };
  return { ok: true };
}

/** Only a blocked user. */
export function decideUnblock(state: BlockState): UserModerationDecision {
  return state.blockedAt
    ? { ok: true }
    : { ok: false, refusal: 'USER_NOT_BLOCKED' };
}

/** The kind of a block's reason, picked in the dialog (#71, Figma S-02b); the text says more. */
export const BLOCK_REASON_KINDS = [
  'spam',
  'dangerous',
  'repeated',
  'other',
] as const;
export type BlockReasonKind = (typeof BLOCK_REASON_KINDS)[number];

/** As the dialog's chips say it; the blocked user's e-mail says the same. */
export const BLOCK_REASON_LABELS: Record<BlockReasonKind, string> = {
  spam: 'Spam nebo podvod',
  dangerous: 'Nebezpečné chování',
  repeated: 'Opakované porušení',
  other: 'Jiné',
};

/**
 * What becomes of the blocked organizer's upcoming events (#71, Adela's design approved by the
 * PO): `cancel` (the default) – the people signed up get an e-mail and unblocking doesn't bring
 * them back; `deactivate` – gone without an e-mail, and unblocking publishes them again.
 */
export const UPCOMING_CHOICES = ['cancel', 'deactivate'] as const;
export type UpcomingChoice = (typeof UPCOMING_CHOICES)[number];

export type BlockRequest = {
  reason: string;
  reasonKind: BlockReasonKind;
  upcoming: UpcomingChoice;
};
