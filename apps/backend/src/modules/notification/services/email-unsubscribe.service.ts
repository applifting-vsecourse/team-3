import { EmailGroup } from '@/modules/notification/domain/email-preferences';
import { readUnsubscribe } from '@/modules/notification/domain/unsubscribe';
import { NotificationCenterRepository } from '@/modules/notification/repositories/notification-center.repository';
import { Config } from '@/shared/config/config.service';
import { Injectable, NotFoundException } from '@nestjs/common';

export type UnsubscribeState = { group: EmailGroup; isSubscribed: boolean };

const invalidLink = (): NotFoundException =>
  new NotFoundException({
    code: 'UNSUBSCRIBE_LINK_INVALID',
    message:
      'Odkaz na odhlášení neplatí. E-maily si nastavíš v nastavení účtu.',
  });

/**
 * „Odhlásit tyhle e-maily“ from an e-mail's footer or the mail client's own button (QA-A059):
 * the signed token alone says whose switch, no session. It changes only that one switch of
 * the e-mail settings (PO-13), as the switch on /profil/nastaveni would.
 */
@Injectable()
export class EmailUnsubscribeService {
  constructor(
    private readonly repository: NotificationCenterRepository,
    private readonly config: Config,
  ) {}

  async state(token: string): Promise<UnsubscribeState> {
    const { userId, group } = this.read(token);
    const preferences = await this.repository.findEmailPreferences(userId);
    if (!preferences) throw invalidLink();
    return { group, isSubscribed: preferences[group] };
  }

  /** Off (`false`), or back on with „Vrátit“ (`true`). */
  async set(token: string, isSubscribed: boolean): Promise<UnsubscribeState> {
    const { userId, group } = this.read(token);
    if (!(await this.repository.findEmailPreferences(userId))) {
      throw invalidLink();
    }
    const preferences = await this.repository.updateEmailPreferences(userId, {
      [group]: isSubscribed,
    });
    return { group, isSubscribed: preferences[group] };
  }

  private read(token: string): { userId: string; group: EmailGroup } {
    const unsubscribe = readUnsubscribe(token, this.config.betterAuthSecret);
    if (!unsubscribe) throw invalidLink();
    return unsubscribe;
  }
}
