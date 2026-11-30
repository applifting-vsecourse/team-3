import {
  isLuhnValid,
  normalizeCardNumber,
  parseExpiry,
  simulateCardPayment,
  type CardInput,
} from './card';

const now = new Date('2026-11-29T10:00:00.000Z');
const card = (
  overrides: Partial<Record<'cardNumber' | 'expiry' | 'cvc', string>> = {},
): CardInput => ({
  cardNumber: '4242 4242 4242 4242',
  expiry: '12/34',
  cvc: '123',
  ...overrides,
});

describe('the simulated card (#354)', () => {
  it('Stripe’s test card 4242 4242 4242 4242 passes', () => {
    expect(simulateCardPayment(card(), now)).toEqual({ ok: true });
    expect(
      simulateCardPayment(card({ cardNumber: '4242-4242-4242-4242' }), now),
    ).toEqual({ ok: true });
  });

  it('Stripe’s decline card 4000 0000 0000 0002 is declined by the „bank“', () => {
    expect(
      simulateCardPayment(card({ cardNumber: '4000 0000 0000 0002' }), now),
    ).toEqual({ ok: false, refusal: 'CARD_DECLINED' });
  });

  it('any other valid number is refused: nobody pays with a real card in a demo', () => {
    // a valid Luhn number that isn't a test card
    expect(
      simulateCardPayment(card({ cardNumber: '5555 5555 5555 4444' }), now),
    ).toEqual({ ok: false, refusal: 'TEST_CARD_ONLY' });
  });

  it.each([
    [
      'a mistyped number',
      { cardNumber: '4242 4242 4242 4241' },
      'INVALID_CARD_NUMBER',
    ],
    [
      'letters in the number',
      { cardNumber: '4242 abcd' },
      'INVALID_CARD_NUMBER',
    ],
    ['an impossible month', { expiry: '13/30' }, 'INVALID_EXPIRY'],
    ['an expiry without a slash', { expiry: '1234' }, 'INVALID_EXPIRY'],
    ['last month', { expiry: '10/26' }, 'CARD_EXPIRED'],
    ['a short CVC', { cvc: '12' }, 'INVALID_CVC'],
  ])('refuses %s', (_, overrides, refusal) => {
    expect(simulateCardPayment(card(overrides), now)).toEqual({
      ok: false,
      refusal,
    });
  });

  it('a card is valid through the last day of its month', () => {
    expect(simulateCardPayment(card({ expiry: '11/26' }), now)).toEqual({
      ok: true,
    });
    expect(simulateCardPayment(card({ expiry: '11 / 2026' }), now)).toEqual({
      ok: true,
    });
  });
});

describe('card helpers', () => {
  it('normalizes spaces and dashes', () => {
    expect(normalizeCardNumber(' 4242-4242 4242 4242 ')).toBe(
      '4242424242424242',
    );
  });

  it('Luhn', () => {
    expect(isLuhnValid('4242424242424242')).toBe(true);
    expect(isLuhnValid('4000000000000002')).toBe(true);
    expect(isLuhnValid('4242424242424241')).toBe(false);
    expect(isLuhnValid('42')).toBe(false);
  });

  it('expiry MM/RR or MM/RRRR', () => {
    expect(parseExpiry('3/27')).toEqual({ year: 2027, month: 3 });
    expect(parseExpiry('03/2027')).toEqual({ year: 2027, month: 3 });
    expect(parseExpiry('00/27')).toBeNull();
  });
});
