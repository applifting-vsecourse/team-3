import {
  AdminStatsCounts,
  AdminStatsRepository,
} from '@/modules/admin/repositories/admin-stats.repository';
import {
  ModerationHistoryRepository,
  type HistoryItem,
} from '@/modules/admin/repositories/moderation-history.repository';
import { Injectable } from '@nestjs/common';

export type AdminStats = AdminStatsCounts & {
  /** „Poslední: …“ (Figma S-03): the newest row of the history, as the history shows it. */
  lastAction: HistoryItem | null;
};

/** „Statistiky“ in the superadmin's Správa (#353, Figma S-03): one answer for the whole tab. */
@Injectable()
export class AdminStatsService {
  constructor(
    private readonly repository: AdminStatsRepository,
    private readonly history: ModerationHistoryRepository,
  ) {}

  async stats(now: Date = new Date()): Promise<AdminStats> {
    const [counts, page] = await Promise.all([
      this.repository.counts(now),
      this.history.list({ filter: 'all', period: 'all', q: '', page: 1 }, now),
    ]);
    return { ...counts, lastAction: page.items[0] ?? null };
  }
}
