import type { CheckoutService } from '@/modules/premium/services/checkout.service';
import { PremiumService } from '@/modules/premium/services/premium.service';
import type { Config } from '@/shared/config/config.service';
import { NotFoundException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { mock } from 'jest-mock-extended';
import {
  ConfirmPaymentDto,
  CreatePaymentDto,
  SpendCreditDto,
} from './dto/premium.dto';
import { PaymentsController } from './payments.controller';
import { PremiumEnabledGuard } from './premium-enabled.guard';
import { PlansController, PremiumController } from './premium.controller';
import { PromotionsController } from './promotions.controller';
import { ToppingsController } from './toppings.controller';

// the real guards pull in BetterAuth (ESM); the controllers are called directly here
jest.mock('@/shared/auth/guards/verified-user.guard', () => ({
  VerifiedUserGuard: class VerifiedUserGuard {},
}));
jest.mock('@/shared/auth/guards/authenticated-user.guard', () => ({
  AuthenticatedUserGuard: class AuthenticatedUserGuard {},
}));

const invalidOf = (
  dto: new () => object,
  body: Record<string, unknown>,
): string[] =>
  validateSync(plainToInstance(dto, body), {
    whitelist: true,
    forbidNonWhitelisted: true,
  }).map((error) => error.property);

describe('CreatePaymentDto (#354)', () => {
  it.each([{ product: 'plus' }, { product: 'topping', eventId: 'e1' }])(
    'takes %o',
    (body) => {
      expect(invalidOf(CreatePaymentDto, body)).toEqual([]);
    },
  );

  it('refuses an unknown product and a price from the client', () => {
    expect(invalidOf(CreatePaymentDto, { product: 'gold' })).toEqual([
      'product',
    ]);
    expect(invalidOf(CreatePaymentDto, { product: 'plus', amount: 1 })).toEqual(
      ['amount'],
    );
  });
});

describe('ConfirmPaymentDto (#354)', () => {
  const card = {
    cardNumber: '4242 4242 4242 4242',
    expiry: '12/34',
    cvc: '123',
  };

  it('takes the test card', () => {
    expect(invalidOf(ConfirmPaymentDto, card)).toEqual([]);
  });

  it.each([
    [{ ...card, cardNumber: 'abcd' }, 'cardNumber'],
    [{ ...card, expiry: '1234' }, 'expiry'],
    [{ ...card, cvc: '12a' }, 'cvc'],
    [{ ...card, cardholder: 'Jan' }, 'cardholder'],
  ])('refuses %o at %s', (body, field) => {
    expect(invalidOf(ConfirmPaymentDto, body)).toEqual([field]);
  });

  it('the messages are Czech, for the field', () => {
    const [error] = validateSync(
      plainToInstance(ConfirmPaymentDto, { ...card, cvc: '1' }),
    );
    expect(Object.values(error.constraints ?? {})).toEqual([
      'CVC má 3 nebo 4 číslice.',
    ]);
  });
});

describe('SpendCreditDto', () => {
  it('accepts a legacy request or a known source and rejects an invalid one', () => {
    expect(invalidOf(SpendCreditDto, {})).toEqual([]);
    for (const expectedSource of ['plan', 'starter', 'purchased']) {
      expect(invalidOf(SpendCreditDto, { expectedSource })).toEqual([]);
    }
    for (const expectedSource of [null, 'free', '']) {
      expect(invalidOf(SpendCreditDto, { expectedSource })).toEqual([
        'expectedSource',
      ]);
    }
  });
});

describe('the premium controllers', () => {
  it('passes the source the organizer confirmed for both actions', async () => {
    const premium = mock<PremiumService>();
    const user = { id: 'me' } as never;
    const body = { expectedSource: 'starter' } as const;

    await new ToppingsController(premium).top('e1', user, body);
    await new PromotionsController(premium).promote('e2', user, body);

    expect(premium.topEvent).toHaveBeenCalledWith('me', 'e1', 'starter');
    expect(premium.promoteEvent).toHaveBeenCalledWith('me', 'e2', 'starter');
  });

  it('every one is behind PREMIUM_ENABLED', () => {
    for (const controller of [
      PlansController,
      PremiumController,
      PaymentsController,
      ToppingsController,
    ]) {
      expect(Reflect.getMetadata(GUARDS_METADATA, controller)).toEqual([
        PremiumEnabledGuard,
      ]);
    }
  });

  it('switched off they are 404, as if they didn’t exist', () => {
    expect(() =>
      new PremiumEnabledGuard({
        premiumEnabled: false,
      } as Config).canActivate(),
    ).toThrow(NotFoundException);
    expect(
      new PremiumEnabledGuard({ premiumEnabled: true } as Config).canActivate(),
    ).toBe(true);
  });

  it('pass the session’s user, never one from the request', async () => {
    const premium = mock<PremiumService>();
    const user = { id: 'me' } as never;

    const checkout = mock<CheckoutService>();
    const payments = new PaymentsController(premium, checkout);
    await payments.create({ product: 'plus' }, user);
    expect(premium.createPayment).toHaveBeenCalledWith('me', {
      product: 'plus',
    });

    await payments.startCheckout({ product: 'plus', origin: 'plans' }, user);
    expect(checkout.start).toHaveBeenCalledWith('me', {
      product: 'plus',
      origin: 'plans',
    });

    await payments.settle('p1', user);
    expect(checkout.settle).toHaveBeenCalledWith(user, 'p1');

    await new ToppingsController(premium).top('e1', user);
    expect(premium.topEvent).toHaveBeenCalledWith('me', 'e1', undefined);

    await new PremiumController(premium).me(user);
    expect(premium.status).toHaveBeenCalledWith('me');

    await new PremiumController(premium).placements(user);
    expect(premium.placements).toHaveBeenCalledWith('me');
  });
});
