import { MailModule } from '@/core/email/mail.module';
import { PrismaModule } from '@/core/prisma/prisma.module';
import { EventModule } from '@/modules/event/event.module';
import { NotificationModule } from '@/modules/notification/notification.module';
import { AuthModule } from '@/shared/auth/auth.module';
import { Module } from '@nestjs/common';
import { AdminActionsController } from './controllers/admin-actions.controller';
import { AdminDirectoryController } from './controllers/admin-directory.controller';
import { AdminEventsController } from './controllers/admin-events.controller';
import { AdminGroupsController } from './controllers/admin-groups.controller';
import { AdminRatingsController } from './controllers/admin-ratings.controller';
import { AdminReportsController } from './controllers/admin-reports.controller';
import { AdminStatsController } from './controllers/admin-stats.controller';
import { AdminUsersController } from './controllers/admin-users.controller';
import { AdminDirectoryRepository } from './repositories/admin-directory.repository';
import { AdminStatsRepository } from './repositories/admin-stats.repository';
import { EventModerationRepository } from './repositories/event-moderation.repository';
import { GroupModerationRepository } from './repositories/group-moderation.repository';
import { ModerationHistoryRepository } from './repositories/moderation-history.repository';
import { RatingModerationRepository } from './repositories/rating-moderation.repository';
import { ReportModerationRepository } from './repositories/report-moderation.repository';
import { UserModerationRepository } from './repositories/user-moderation.repository';
import { AdminDirectoryService } from './services/admin-directory.service';
import { AdminStatsService } from './services/admin-stats.service';
import { EventModerationService } from './services/event-moderation.service';
import { GroupModerationService } from './services/group-moderation.service';
import { ModerationHistoryService } from './services/moderation-history.service';
import { RatingModerationService } from './services/rating-moderation.service';
import { ReportModerationService } from './services/report-moderation.service';
import { UserModerationService } from './services/user-moderation.service';

/**
 * The superadmin (#308, B-063): deactivating and restoring events, blocking users,
 * deleting ratings, the queue of reports (#542, B-062), „Akce a lidé“ (#353) and the history of
 * interventions with „Vrátit“ (#71), deactivating groups (#71) and „Statistiky“ (#353). `/api/admin/*`, all behind
 * `AdminGuard`.
 */
@Module({
  // AuthModule and PrismaModule: AdminGuard reads the session and the role;
  // NotificationModule: a deactivated event's people hear of it (#464); EventModule: a block
  // cancels the upcoming events as a deleted account does, MailModule e-mails the blocked (#71)
  imports: [
    PrismaModule,
    AuthModule,
    NotificationModule,
    EventModule,
    MailModule,
  ],
  controllers: [
    AdminEventsController,
    AdminGroupsController,
    AdminUsersController,
    AdminRatingsController,
    AdminReportsController,
    AdminDirectoryController,
    AdminActionsController,
    AdminStatsController,
  ],
  providers: [
    EventModerationService,
    EventModerationRepository,
    GroupModerationService,
    GroupModerationRepository,
    UserModerationService,
    UserModerationRepository,
    RatingModerationService,
    RatingModerationRepository,
    ReportModerationService,
    ReportModerationRepository,
    AdminDirectoryService,
    AdminDirectoryRepository,
    ModerationHistoryService,
    ModerationHistoryRepository,
    AdminStatsService,
    AdminStatsRepository,
  ],
})
export class AdminModule {}
