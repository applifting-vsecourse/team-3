import {
  OpenReportsQueue,
  ReportModerationRepository,
} from '@/modules/admin/repositories/report-moderation.repository';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

/** The superadmin's queue of reports (#542): what is open, and „Vyřešeno“. */
@Injectable()
export class ReportModerationService {
  constructor(private readonly repository: ReportModerationRepository) {}

  listOpen(): Promise<OpenReportsQueue> {
    return this.repository.listOpen();
  }

  async resolve(
    reportId: string,
    adminId: string,
    now: Date = new Date(),
  ): Promise<void> {
    const outcome = await this.repository.resolve(reportId, adminId, now);
    if (!outcome) throw new NotFoundException('Nahlášení neexistuje.');
    if (outcome === 'not-open') {
      throw new ConflictException({
        code: 'REPORT_NOT_OPEN',
        message: 'Nahlášení už je vyřešené.',
      });
    }
  }
}
