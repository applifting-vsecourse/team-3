import { PrismaModule } from '@/core/prisma/prisma.module';
import { Module } from '@nestjs/common';
import { PersonRepository } from './repositories/person.repository';
import { PersonNameService } from './services/person-name.service';

/** #346: whose full name the viewer sees; every module showing people imports it. */
@Module({
  imports: [PrismaModule],
  providers: [PersonNameService, PersonRepository],
  exports: [PersonNameService],
})
export class PersonModule {}
