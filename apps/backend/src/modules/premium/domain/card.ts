/**
 * The simulated card payment (#354): no gateway, no money. Only Stripe's documented test
 * numbers mean anything (docs.stripe.com/testing): 4242 4242 4242 4242 is paid, 4000 0000 0000
 * 0002 is declined by the „bank“. Any other number is refused before it would look like a real
 * charge — nobody should type their own card into a demo. The card's data is checked here and
 * dropped: nothing about it is stored or logged, only the payment's amount, type and status.
 */
export const TEST_CARD_APPROVED = '4242424242424242';
export const TEST_CARD_DECLINED = '4000000000000002';

export type CardInput = { cardNumber: string; expiry: string; cvc: string };

export type CardRefusal =
  | 'INVALID_CARD_NUMBER'
  | 'INVALID_EXPIRY'
  | 'CARD_EXPIRED'
  | 'INVALID_CVC'
  | 'TEST_CARD_ONLY'
  | 'CARD_DECLINED';

export type CardResult = { ok: true } | { ok: false; refusal: CardRefusal };

/** Digits only: spaces and dashes as people type them are fine. */
export const normalizeCardNumber = (value: string): string =>
  value.replace(/[\s-]/g, '');

/** The Luhn checksum every card number carries (ISO/IEC 7812). */
export const isLuhnValid = (digits: string): boolean => {
  if (!/^\d{12,19}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let digit = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
};

/**
 * „MM/RR“ (or „MM / RR“, „MM/RRRR“) → the month it is valid through, or null. A card is valid
 * through the last day of its month.
 */
export const parseExpiry = (
  value: string,
): { year: number; month: number } | null => {
  const match = /^\s*(\d{1,2})\s*\/\s*(\d{2}|\d{4})\s*$/.exec(value);
  if (!match) return null;
  const month = Number(match[1]);
  const year =
    match[2].length === 2 ? 2000 + Number(match[2]) : Number(match[2]);
  if (month < 1 || month > 12) return null;
  return { year, month };
};

/** Expired once its month is over; compared in UTC, a day either way doesn't matter here. */
export const isExpired = (
  expiry: { year: number; month: number },
  now: Date,
): boolean =>
  expiry.year < now.getUTCFullYear() ||
  (expiry.year === now.getUTCFullYear() &&
    expiry.month < now.getUTCMonth() + 1);

/** The order a real form checks it in: number, expiry, CVC, then the „bank“. */
export const simulateCardPayment = (card: CardInput, now: Date): CardResult => {
  const number = normalizeCardNumber(card.cardNumber);
  if (!isLuhnValid(number))
    return { ok: false, refusal: 'INVALID_CARD_NUMBER' };
  const expiry = parseExpiry(card.expiry);
  if (!expiry) return { ok: false, refusal: 'INVALID_EXPIRY' };
  if (isExpired(expiry, now)) return { ok: false, refusal: 'CARD_EXPIRED' };
  if (!/^\d{3,4}$/.test(card.cvc.trim()))
    return { ok: false, refusal: 'INVALID_CVC' };
  if (number === TEST_CARD_DECLINED)
    return { ok: false, refusal: 'CARD_DECLINED' };
  if (number !== TEST_CARD_APPROVED)
    return { ok: false, refusal: 'TEST_CARD_ONLY' };
  return { ok: true };
};
