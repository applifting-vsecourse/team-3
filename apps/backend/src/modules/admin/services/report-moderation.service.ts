import {
  ReportModerationRepository,
  type QueueParams,
  type ReportQueue,
} from '@/modules/admin/repositories/report-moderation.repository';
import type { ReportTarget } from '@/modules/admin/repositories/report-resolution';
import { Injectable } from '@nestjs/common';

/**
 * The superadmin's queue of reports (#542, #71): reported targets with their reports, and
 * dismissing them. Interventions close them themselves (deactivation, block, deleting a rating).
 */
@Injectable()
export class ReportModerationService {
  constructor(private readonly repository: ReportModerationRepository) {}

  list(params: QueueParams): Promise<ReportQueue> {
    return this.repository.listTargets(params);
  }

  /**
   * Rejects the targets' open reports, with an optional reason for the history (#71); how many
   * it closed, zero when none was open.
   */
  async dismiss(
    targets: readonly ReportTarget[],
    adminId: string,
    reason: string = '',
    now: Date = new Date(),
  ): Promise<{ dismissed: number }> {
    return {
      dismissed: await this.repository.dismiss(
        targets,
        adminId,
        reason.trim(),
        now,
      ),
    };
  }
}
