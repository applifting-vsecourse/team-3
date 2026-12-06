import { PrismaModule } from '@/core/prisma/prisma.module';
import { AuthModule } from '@/shared/auth/auth.module';
import { Module } from '@nestjs/common';
import { ReportsController } from './controllers/reports.controller';
import { ReportRepository } from './repositories/report.repository';
import { ReportService } from './services/report.service';

/** „Nahlásit“ (#542, PO-17): users report events, users, groups and ratings (#67); the superadmin's queue is in admin. */
@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [ReportsController],
  providers: [ReportService, ReportRepository],
})
export class ReportModule {}
