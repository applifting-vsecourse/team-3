import {
  OpenReportsQueue,
  ReportModerationRepository,
} from '@/modules/admin/repositories/report-moderation.repository';
import { type ReportOutcome } from '@/modules/report/domain/report';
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

  /** Closes a report with the outcome and the note (#596); 409 when it is closed or, for an action, none was taken. */
  async resolve(
    reportId: string,
    adminId: string,
    input: { outcome: ReportOutcome; note: string },
    now: Date = new Date(),
  ): Promise<void> {
    const result = await this.repository.resolve(reportId, adminId, input, now);
    if (!result) throw new NotFoundException('Nahlášení neexistuje.');
    if (result === 'no-action') {
      throw new ConflictException({
        code: 'NO_ACTION_TAKEN',
        message:
          'Zásah ještě neproběhl. Nejdřív akci nebo skupinu deaktivuj, uživatele zablokuj nebo hodnocení smaž, nebo nahlášení zamítni.',
      });
    }
    if (result === 'not-open') {
      throw new ConflictException({
        code: 'REPORT_NOT_OPEN',
        message: 'Nahlášení už je vyřešené.',
      });
    }
  }
}
