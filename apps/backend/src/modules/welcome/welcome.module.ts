import { PrismaModule } from '@/core/prisma/prisma.module';
import { Module } from '@nestjs/common';
import { WelcomeController } from './controllers/welcome.controller';

@Module({
  imports: [PrismaModule],
  controllers: [WelcomeController],
})
export class WelcomeModule {}
