import { MailModule } from '@/core/email/mail.module';
import { PrismaModule } from '@/core/prisma/prisma.module';
import { PersonModule } from '@/modules/person/person.module';
import { AuthModule } from '@/shared/auth/auth.module';
import { Module } from '@nestjs/common';
import { EmailUnsubscribeController } from './controllers/email-unsubscribe.controller';
import { NotificationsController } from './controllers/notifications.controller';
import { EventReminderRepository } from './repositories/event-reminder.repository';
import { ExpiredRequestRepository } from './repositories/expired-request.repository';
import { NotificationCenterRepository } from './repositories/notification-center.repository';
import { NotificationCleanupRepository } from './repositories/notification-cleanup.repository';
import { NotificationWaitingRepository } from './repositories/notification-waiting.repository';
import { NotificationRepository } from './repositories/notification.repository';
import { PromotionNotificationRepository } from './repositories/promotion-notification.repository';
import { RatingInvitationRepository } from './repositories/rating-invitation.repository';
import { EmailUnsubscribeService } from './services/email-unsubscribe.service';
import { EventReminderService } from './services/event-reminder.service';
import { ExpiredRequestService } from './services/expired-request.service';
import { NotificationCenterService } from './services/notification-center.service';
import { NotificationCleanupService } from './services/notification-cleanup.service';
import { NotificationService } from './services/notification.service';
import { PromotionNotificationService } from './services/promotion-notification.service';
import { RatingInvitationService } from './services/rating-invitation.service';

/**
 * E-mails about events (#177) and the centre of upozornění (#86). Import it
 * and inject `NotificationService`; `notify(...)` is all a service calls.
 */
@Module({
  // MailModule: the shared `EmailService`, the same transport as the account e-mails
  // AuthModule: the session guards of the centre's API
  // PersonModule: full name or nickname by who reads it (#346)
  imports: [PrismaModule, MailModule, AuthModule, PersonModule],
  controllers: [NotificationsController, EmailUnsubscribeController],
  providers: [
    NotificationCenterService,
    NotificationCenterRepository,
    NotificationWaitingRepository,
    EmailUnsubscribeService,
    NotificationCleanupService,
    NotificationCleanupRepository,
    NotificationService,
    NotificationRepository,
    RatingInvitationService,
    RatingInvitationRepository,
    EventReminderService,
    EventReminderRepository,
    ExpiredRequestService,
    ExpiredRequestRepository,
    PromotionNotificationService,
    PromotionNotificationRepository,
  ],
  // PromotionNotificationService: premium starts it right after a promotion (#104)
  exports: [NotificationService, PromotionNotificationService],
})
export class NotificationModule {}
