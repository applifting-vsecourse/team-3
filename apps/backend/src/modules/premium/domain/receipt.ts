import type { EventNotificationEmailProps } from '@/core/email/templates/event-notification';
import type { Product } from './plan';

const PRAGUE_DAY = new Intl.DateTimeFormat('cs-CZ', {
  timeZone: 'Europe/Prague',
  day: 'numeric',
  month: 'numeric',
  year: 'numeric',
});

const PRAGUE_TIME = new Intl.DateTimeFormat('cs-CZ', {
  timeZone: 'Europe/Prague',
  day: 'numeric',
  month: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

const PRODUCT_NAME: Record<Product, string> = {
  plus: 'Plus na měsíc',
  topping: 'Topování akce',
  promotion: 'Propagace akce',
};

export type PaidPayment = {
  id: string;
  product: Product;
  amount: number;
  confirmedAt: Date;
  /** After a month of Plus: until when it lasts now. */
  plusValidUntil: Date | null;
};

/**
 * The confirmation after paying (#354 „Po zaplacení přijde potvrzovací e-mail“): what was
 * bought, the price, when, and for Plus until when it lasts, like a receipt (Apple, Google
 * Play). The payment is simulated, so the e-mail says nothing was charged.
 */
export const composePaymentReceipt = (
  payment: PaidPayment,
  frontendUrl: string,
): { subject: string; email: EventNotificationEmailProps } => {
  const name = PRODUCT_NAME[payment.product];
  const details = [
    { label: 'Co', value: name },
    { label: 'Cena', value: `${payment.amount} Kč` },
    { label: 'Zaplaceno', value: PRAGUE_TIME.format(payment.confirmedAt) },
  ];
  if (payment.product === 'plus' && payment.plusValidUntil) {
    details.push({
      label: 'Plus platí do',
      value: PRAGUE_DAY.format(payment.plusValidUntil),
    });
  }
  const next = {
    plus: 'Topování a propagace z Plus použiješ v detailu své akce, kolik ti jich zbývá, uvidíš v Můj profil.',
    topping: 'Použiješ ho v detailu své akce.',
    promotion: 'Použiješ ji v detailu své akce.',
  }[payment.product];
  return {
    subject: `Potvrzení platby: ${name}`,
    email: {
      preview: `Platba ${payment.amount} Kč za ${name.toLocaleLowerCase('cs')} proběhla.`,
      heading: 'Platba proběhla',
      paragraphs: [
        `Díky, ${name.toLocaleLowerCase('cs')} je tvoje. ${next}`,
        'Platba je jen simulovaná, nic se nezaplatilo.',
      ],
      details,
      quote: null,
      action: {
        label: 'Zobrazit tarif',
        url: new URL('/profil', frontendUrl).toString(),
      },
    },
  };
};
