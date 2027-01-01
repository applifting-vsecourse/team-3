import { PrismaModule } from '@/core/prisma/prisma.module';
import { NotificationModule } from '@/modules/notification/notification.module';
import { AuthModule } from '@/shared/auth/auth.module';
import { Module } from '@nestjs/common';
import { PaymentsController } from './controllers/payments.controller';
import { PremiumEnabledGuard } from './controllers/premium-enabled.guard';
import {
  PlansController,
  PremiumController,
} from './controllers/premium.controller';
import { PromotionsController } from './controllers/promotions.controller';
import { ToppingsController } from './controllers/toppings.controller';
import { PremiumRepository } from './repositories/premium.repository';
import { CheckoutService } from './services/checkout.service';
import { PremiumService } from './services/premium.service';
import { StripeCheckoutGateway } from './services/stripe-checkout.gateway';

/**
 * Tarify, the simulated payment, topping (#354, #69) and promotion (#104). README.md has the rules.
 * Exports `PremiumService` for the friend-request limit (#473), which follows the plan.
 */
@Module({
  // NotificationModule: the promotion's scheduler is started right after promoting (#104)
  imports: [PrismaModule, AuthModule, NotificationModule],
  controllers: [
    PlansController,
    PremiumController,
    PaymentsController,
    ToppingsController,
    PromotionsController,
  ],
  providers: [
    PremiumService,
    PremiumRepository,
    PremiumEnabledGuard,
    CheckoutService,
    StripeCheckoutGateway,
  ],
  exports: [PremiumService],
})
export class PremiumModule {}
