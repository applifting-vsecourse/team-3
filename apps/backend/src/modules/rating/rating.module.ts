import { PrismaModule } from '@/core/prisma/prisma.module';
import { NotificationModule } from '@/modules/notification/notification.module';
import { PersonModule } from '@/modules/person/person.module';
import { AuthModule } from '@/shared/auth/auth.module';
import { Module } from '@nestjs/common';
import { EventRatingController } from './controllers/event-rating.controller';
import { ParticipantRatingsController } from './controllers/participant-ratings.controller';
import { RatingRepository } from './repositories/rating.repository';
import { RatingService } from './services/rating.service';

@Module({
  // NotificationModule: the upozornění on a new rating (PO 26. 11.)
  // PersonModule: whose full name the viewer sees (#346)
  imports: [PrismaModule, AuthModule, NotificationModule, PersonModule],
  controllers: [EventRatingController, ParticipantRatingsController],
  providers: [RatingService, RatingRepository],
})
export class RatingModule {}
