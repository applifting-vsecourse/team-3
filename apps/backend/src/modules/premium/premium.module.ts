import { PrismaModule } from '@/core/prisma/prisma.module';
import { AuthModule } from '@/shared/auth/auth.module';
import { Module } from '@nestjs/common';
import { PaymentsController } from './controllers/payments.controller';
import { PremiumEnabledGuard } from './controllers/premium-enabled.guard';
import {
  PlansController,
  PremiumController,
} from './controllers/premium.controller';
import { ToppingsController } from './controllers/toppings.controller';
import { PremiumRepository } from './repositories/premium.repository';
import { PremiumService } from './services/premium.service';

/**
 * Tarify, the simulated payment and topping (#354, #69). README.md has the rules.
 * Exports `PremiumService` for the friend-request limit (#473), which follows the plan.
 */
@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [
    PlansController,
    PremiumController,
    PaymentsController,
    ToppingsController,
  ],
  providers: [PremiumService, PremiumRepository, PremiumEnabledGuard],
  exports: [PremiumService],
})
export class PremiumModule {}
