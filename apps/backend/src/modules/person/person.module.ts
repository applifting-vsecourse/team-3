import { PrismaModule } from '@/core/prisma/prisma.module';
import { Module } from '@nestjs/common';
import { PersonPhotoRepository } from './repositories/person-photo.repository';
import { PersonRepository } from './repositories/person.repository';
import { PersonNameService } from './services/person-name.service';
import { PersonPhotoService } from './services/person-photo.service';

/** #346: whose full name, and whose photo, the viewer sees; every module showing people imports it. */
@Module({
  imports: [PrismaModule],
  providers: [
    PersonNameService,
    PersonRepository,
    PersonPhotoService,
    PersonPhotoRepository,
  ],
  exports: [PersonNameService, PersonPhotoService],
})
export class PersonModule {}
