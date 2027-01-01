import { MailModule } from '@/core/email/mail.module';
import { PrismaModule } from '@/core/prisma/prisma.module';
import { EventModule } from '@/modules/event/event.module';
import { PersonModule } from '@/modules/person/person.module';
import { PremiumModule } from '@/modules/premium/premium.module';
import { AuthModule } from '@/shared/auth/auth.module';
import { Module } from '@nestjs/common';
import { RecapsController } from './controllers/recaps.controller';
import { RecapDeliveryRepository } from './repositories/recap-delivery.repository';
import { RecapRepository } from './repositories/recap.repository';
import { RecapDeliveryService } from './services/recap-delivery.service';
import { RecapService } from './services/recap.service';

/** Měsíc v kostce and Rok v kostce. README.md has the rules. */
@Module({
  // EventModule: the tips for next month are the ordinary public list
  // PersonModule: whose full name the viewer sees
  // PremiumModule: the plan decides only whether the last card offers Plus
  imports: [
    PrismaModule,
    AuthModule,
    MailModule,
    EventModule,
    PersonModule,
    PremiumModule,
  ],
  controllers: [RecapsController],
  providers: [
    RecapService,
    RecapRepository,
    RecapDeliveryService,
    RecapDeliveryRepository,
  ],
})
export class RecapModule {}
