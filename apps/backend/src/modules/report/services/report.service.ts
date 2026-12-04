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
  OWN_GROUP: 'Skupinu, kterou spravuješ, nahlásit nejde.',
  OWN_RATING: 'Vlastní hodnocení nahlásit nejde.',
  GROUP_INACTIVE: 'Skupina už není aktivní.',
};

const NOT_FOUND_MESSAGES: Record<NewReport['targetType'], string> = {
  event: 'Akce neexistuje.',
  user: 'Uživatel neexistuje.',
  group: 'Skupina neexistuje.',
  rating: 'Hodnocení neexistuje.',
  participant_rating: 'Hodnocení neexistuje.',
};

/**
 * „Nahlásit“ (#542, PO-17; #67): a signed-in user reports an event, a user, a group or a rating
 * to the superadmin. A second report of the same target while the first is open
 * writes nothing, so nothing piles up, and says so: the reporter learns that they already
 * reported it (#67), which tells them nothing new. The target never learns who it was.
 */
@Injectable()
export class ReportService {
  constructor(private readonly repository: ReportRepository) {}

  /** `duplicate`: the reporter's open report of the target was there already. */
  async report(
    reporterId: string,
    report: NewReport,
  ): Promise<'created' | 'duplicate'> {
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
    return decision.outcome;
  }
}
