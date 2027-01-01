import type { EventNotificationEmailProps } from '@/core/email/templates/event-notification';
import { formatWhen } from '@/modules/notification/domain/format-when';
import type { Product } from './plan';

/** What the e-mail calls each product: the same names as /platba. */
export const PRODUCT_NAMES: Record<Product, string> = {
  plus: 'Tarif Plus na měsíc',
  plus_year: 'Tarif Plus na rok',
  topping: '1 topování akce',
  promotion: '1 promování akce',
};

const dayOf = new Intl.DateTimeFormat('cs-CZ', {
  day: 'numeric',
  month: 'numeric',
  year: 'numeric',
  timeZone: 'Europe/Prague',
});

/** „990 Kč“, the space before Kč unbreakable. */
export const formatCrowns = (crowns: number): string =>
  `${crowns.toLocaleString('cs-CZ')}\u00a0Kč`;

export type PaymentEmailInput = {
  product: Product;
  /** Kč, as the payment row has it. */
  amount: number;
  confirmedAt: Date;
  /** Until when Plus lasts after this payment; only for Plus, null otherwise. */
  plusValidUntil: Date | null;
  /** Můj profil, where the plan and the balance are. */
  profileUrl: string;
  /** Paid on Stripe's test page, not with the simulated card. */
  isAtStripe?: boolean;
};

const nextStepOf = (product: Product): string =>
  product === 'topping'
    ? 'Topování použiješ v detailu své akce, kdy budeš chtít. Nepropadá.'
    : product === 'promotion'
      ? 'Promování použiješ v detailu své akce, kdy budeš chtít. Nepropadá.'
      : 'Plus se sám neobnoví. Až bude končit, můžeš ho prodloužit v profilu.';

/**
 * „Platba proběhla“ (#354): what was bought, for how much and, for Plus, until when it lasts.
 * No money moves either way, so the e-mail says so: a simulated card, or Stripe's test mode,
 * where the app never sees the card at all. Nothing from the card is ever in it: this gets
 * only the payment's product, amount and time.
 */
export function composePaymentEmail(input: PaymentEmailInput): {
  subject: string;
  email: EventNotificationEmailProps;
} {
  const name = PRODUCT_NAMES[input.product];
  const price = formatCrowns(input.amount);
  const plusUntil =
    input.plusValidUntil !== null ? dayOf.format(input.plusValidUntil) : null;
  return {
    subject: `Platba proběhla: ${name}`,
    email: {
      preview: `Zaplaceno: ${name} za ${price}.`,
      heading: 'Platba proběhla',
      paragraphs: [
        `Díky, máme zaplaceno: ${name} za ${price}.${plusUntil ? ` Plus máš do ${plusUntil}.` : ''}`,
        nextStepOf(input.product),
        input.isAtStripe
          ? 'Platba proběhla přes Stripe v testovacím režimu, žádné peníze se nestrhly. Údaje z karty jsme vůbec neviděli.'
          : 'Testovací platba, peníze se nestrhly. Údaje z karty neukládáme.',
      ],
      details: [
        { label: 'Co', value: name },
        { label: 'Částka', value: price },
        { label: 'Zaplaceno', value: formatWhen(input.confirmedAt) },
        ...(plusUntil ? [{ label: 'Plus platí do', value: plusUntil }] : []),
      ],
      quote: null,
      action: { label: 'Zobrazit tarif v profilu', url: input.profileUrl },
    },
  };
}
