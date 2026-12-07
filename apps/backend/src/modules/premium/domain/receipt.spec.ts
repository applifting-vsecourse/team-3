import { composePaymentReceipt } from './receipt';

const confirmedAt = new Date('2026-12-07T09:05:00.000Z');

describe('composePaymentReceipt (#354)', () => {
  it('a month of Plus: what, the price, when and until when it lasts', () => {
    const { subject, email } = composePaymentReceipt(
      {
        id: 'p1',
        product: 'plus',
        amount: 99,
        confirmedAt,
        plusValidUntil: new Date('2027-01-07T09:05:00.000Z'),
      },
      'https://hobbyhub.example/',
    );

    expect(subject).toBe('Potvrzení platby: Plus na měsíc');
    expect(email.heading).toBe('Platba proběhla');
    expect(email.details).toEqual([
      { label: 'Co', value: 'Plus na měsíc' },
      { label: 'Cena', value: '99 Kč' },
      { label: 'Zaplaceno', value: '7. 12. 2026 10:05' },
      { label: 'Plus platí do', value: '7. 1. 2027' },
    ]);
    expect(email.paragraphs).toContain(
      'Platba je jen simulovaná, nic se nezaplatilo.',
    );
    expect(email.action).toEqual({
      label: 'Zobrazit tarif',
      url: 'https://hobbyhub.example/profil',
    });
  });

  it('one topping: no validity, says where to use it', () => {
    const { subject, email } = composePaymentReceipt(
      {
        id: 'p2',
        product: 'topping',
        amount: 49,
        confirmedAt,
        plusValidUntil: null,
      },
      'https://hobbyhub.example/',
    );

    expect(subject).toBe('Potvrzení platby: Topování akce');
    expect(email.details.map(({ label }) => label)).toEqual([
      'Co',
      'Cena',
      'Zaplaceno',
    ]);
    expect(email.paragraphs[0]).toBe(
      'Díky, topování akce je tvoje. Použiješ ho v detailu své akce.',
    );
  });
});
