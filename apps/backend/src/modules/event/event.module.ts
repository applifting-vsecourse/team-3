import { PrismaModule } from '@/core/prisma/prisma.module';
import { ImageModule } from '@/modules/image/image.module';
import { NotificationModule } from '@/modules/notification/notification.module';
import { PersonModule } from '@/modules/person/person.module';
import { PremiumModule } from '@/modules/premium/premium.module';
import { AuthModule } from '@/shared/auth/auth.module';
import { Module } from '@nestjs/common';
import { EventsController } from './controllers/events.controller';
import { GroupEventsController } from './controllers/group-events.controller';
import { MyEventsController } from './controllers/my-events.controller';
import { EventRepository } from './repositories/event.repository';
import { EventPreviewCardService } from './services/event-preview-card.service';
import { EventsService } from './services/events.service';

@Module({
  // AuthModule: the detail resolves the session when there is one
  // NotificationModule: e-mails about the participation and the event (#177)
  // PersonModule: whose full name the viewer sees (#346)
  imports: [
    PrismaModule,
    AuthModule,
    NotificationModule,
    PersonModule,
    // the uploaded poster on the link preview
    ImageModule,
    // the paywall of members-only events (#354)
    PremiumModule,
  ],
  controllers: [EventsController, GroupEventsController, MyEventsController],
  providers: [EventsService, EventRepository, EventPreviewCardService],
  exports: [EventsService, EventRepository],
})
export class EventModule {}
