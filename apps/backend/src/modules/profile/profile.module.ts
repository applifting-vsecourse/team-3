import { PrismaModule } from '@/core/prisma/prisma.module';
import { PersonModule } from '@/modules/person/person.module';
import { AuthModule } from '@/shared/auth/auth.module';
import { Module } from '@nestjs/common';
import { ProfileController } from './controllers/profile.controller';
import { ProfileRepository } from './repositories/profile.repository';
import { ProfileService } from './services/profile.service';

@Module({
  // PersonModule: whose full name the owner sees among who rated them (#346)
  imports: [PrismaModule, AuthModule, PersonModule],
  controllers: [ProfileController],
  providers: [ProfileRepository, ProfileService],
})
export class ProfileModule {}
