import { PrismaModule } from '@/core/prisma/prisma.module';
import { AuthModule } from '@/shared/auth/auth.module';
import { Module } from '@nestjs/common';
import { SimulatedInboxLimits } from './controllers/simulated-inbox-limits';
import { SimulatedInboxThrottlerGuard } from './controllers/simulated-inbox-throttler.guard';
import { SimulatedInboxController } from './controllers/simulated-inbox.controller';
import { SimulatedInboxRepository } from './repositories/simulated-inbox.repository';
import { SimulatedInboxService } from './services/simulated-inbox.service';

// The inbox itself comes from the global MailModule (null unless console mailer).
@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [SimulatedInboxController],
  providers: [
    SimulatedInboxService,
    SimulatedInboxRepository,
    SimulatedInboxLimits,
    SimulatedInboxThrottlerGuard,
  ],
})
export class SimulatedInboxModule {}
