import { composePaymentEmail } from './payment-email';

const confirmedAt = new Date('2026-12-06T10:00:00.000Z');
const profileUrl = 'https://hobbyhub.example/profil';

describe('composePaymentEmail (#354)', () => {
  it('a year of Plus: what, how much and until when, simulated', () => {
    const { subject, email } = composePaymentEmail({
      product: 'plus_year',
      amount: 990,
      confirmedAt,
      plusValidUntil: new Date('2027-12-06T10:00:00.000Z'),
      profileUrl,
    });

    expect(subject).toBe('Platba proběhla: Tarif Plus na rok');
    expect(email.heading).toBe('Platba proběhla');
    expect(email.paragraphs[0]).toBe(
      'Díky, máme zaplaceno: Tarif Plus na rok za 990 Kč. Plus máš do 6. 12. 2027.',
    );
    expect(email.paragraphs.join(' ')).toContain(
      'Testovací platba, peníze se nestrhly.',
    );
    expect(email.details).toEqual([
      { label: 'Co', value: 'Tarif Plus na rok' },
      { label: 'Částka', value: '990 Kč' },
      { label: 'Zaplaceno', value: 'ne 6. 12. 2026 v 11:00' },
      { label: 'Plus platí do', value: '6. 12. 2027' },
    ]);
    expect(email.action).toEqual({
      label: 'Zobrazit tarif v profilu',
      url: profileUrl,
    });
  });

  it('paid at Stripe: says the test mode, not the simulation, and still no money', () => {
    const { email } = composePaymentEmail({
      product: 'promotion',
      amount: 99,
      confirmedAt,
      plusValidUntil: null,
      profileUrl,
      isAtStripe: true,
    });
    const text = email.paragraphs.join(' ');

    expect(text).toContain('přes Stripe v testovacím režimu');
    expect(text).toContain('žádné peníze se nestrhly');
    expect(text).not.toContain('simulovaná');
    expect(text).not.toMatch(/cs_test|sk_|session/i);
  });

  it('a topping: no Plus date, where to use it', () => {
    const { subject, email } = composePaymentEmail({
      product: 'topping',
      amount: 49,
      confirmedAt,
      plusValidUntil: null,
      profileUrl,
    });

    expect(subject).toBe('Platba proběhla: 1 topování akce');
    expect(email.paragraphs[0]).toBe(
      'Díky, máme zaplaceno: 1 topování akce za 49 Kč.',
    );
    expect(email.paragraphs[1]).toContain('v detailu své akce');
    expect(email.details.map((detail) => detail.label)).not.toContain(
      'Plus platí do',
    );
  });

  it('never carries anything that looks like a card number', () => {
    const { subject, email } = composePaymentEmail({
      product: 'plus',
      amount: 99,
      confirmedAt,
      plusValidUntil: new Date('2027-01-06T10:00:00.000Z'),
      profileUrl,
    });

    expect(JSON.stringify({ subject, email })).not.toMatch(/\d{4}\s?\d{4}/);
  });
});
