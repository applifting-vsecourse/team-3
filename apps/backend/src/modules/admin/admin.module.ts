import { PrismaModule } from '@/core/prisma/prisma.module';
import { NotificationModule } from '@/modules/notification/notification.module';
import { AuthModule } from '@/shared/auth/auth.module';
import { Module } from '@nestjs/common';
import { AdminEventsController } from './controllers/admin-events.controller';
import { AdminReportsController } from './controllers/admin-reports.controller';
import { AdminUsersController } from './controllers/admin-users.controller';
import { EventModerationRepository } from './repositories/event-moderation.repository';
import { ReportModerationRepository } from './repositories/report-moderation.repository';
import { UserModerationRepository } from './repositories/user-moderation.repository';
import { EventModerationService } from './services/event-moderation.service';
import { ReportModerationService } from './services/report-moderation.service';
import { UserModerationService } from './services/user-moderation.service';

/**
 * The superadmin (#308, B-063): deactivating and restoring events, blocking users,
 * and the queue of reports (#542, B-062). `/api/admin/*`, all behind
 * `AdminGuard`.
 */
@Module({
  // AuthModule and PrismaModule: AdminGuard reads the session and the role;
  // NotificationModule: a deactivated event's people hear of it (#464)
  imports: [PrismaModule, AuthModule, NotificationModule],
  controllers: [
    AdminEventsController,
    AdminUsersController,
    AdminReportsController,
  ],
  providers: [
    EventModerationService,
    EventModerationRepository,
    UserModerationService,
    UserModerationRepository,
    ReportModerationService,
    ReportModerationRepository,
  ],
})
export class AdminModule {}
