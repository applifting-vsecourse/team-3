import { BackgroundWork } from '@/core/shutdown/background-work';
import { Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

@Module({
  providers: [PrismaService, BackgroundWork],
  exports: [PrismaService, BackgroundWork],
})
export class PrismaModule {}
