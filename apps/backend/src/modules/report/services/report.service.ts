import {
  decideReport,
  NewReport,
  ReportRefusal,
} from '@/modules/report/domain/report';
import { ReportRepository } from '@/modules/report/repositories/report.repository';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

const REFUSAL_MESSAGES: Record<ReportRefusal, string> = {
  OWN_EVENT: 'Vlastní akci nahlásit nejde.',
  CANNOT_REPORT_SELF: 'Sám sebe nahlásit nejde.',
};

const NOT_FOUND_MESSAGES: Record<NewReport['targetType'], string> = {
  event: 'Akce neexistuje.',
  user: 'Uživatel neexistuje.',
};

/**
 * „Nahlásit“ (#542, PO-17): a signed-in user reports an event or a user to the superadmin. A
 * second report of the same target while the first is open writes nothing and answers the same,
 * so the reporter can't tell it apart and nothing piles up. The target never learns who it was.
 */
@Injectable()
export class ReportService {
  constructor(private readonly repository: ReportRepository) {}

  async report(reporterId: string, report: NewReport): Promise<void> {
    const decision = await this.repository.create(
      reporterId,
      report,
      decideReport,
    );
    if (!decision) {
      throw new NotFoundException(NOT_FOUND_MESSAGES[report.targetType]);
    }
    if (!decision.ok) {
      throw new ConflictException({
        code: decision.refusal,
        message: REFUSAL_MESSAGES[decision.refusal],
      });
    }
  }
}
