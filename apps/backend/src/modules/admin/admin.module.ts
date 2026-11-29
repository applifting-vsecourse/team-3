import { PrismaModule } from '@/core/prisma/prisma.module';
import { NotificationModule } from '@/modules/notification/notification.module';
import { AuthModule } from '@/shared/auth/auth.module';
import { Module } from '@nestjs/common';
import { AdminEventsController } from './controllers/admin-events.controller';
import { EventModerationRepository } from './repositories/event-moderation.repository';
import { EventModerationService } from './services/event-moderation.service';

/**
 * The superadmin's first cut (#308, part of B-063 without the report queue
 * of B-062): deactivating and restoring events. `/api/admin/*`, all behind
 * `AdminGuard`.
 */
@Module({
  // AuthModule and PrismaModule: AdminGuard reads the session and the role;
  // NotificationModule: a deactivated event's people hear of it (#464)
  imports: [PrismaModule, AuthModule, NotificationModule],
  controllers: [AdminEventsController],
  providers: [EventModerationService, EventModerationRepository],
})
export class AdminModule {}
