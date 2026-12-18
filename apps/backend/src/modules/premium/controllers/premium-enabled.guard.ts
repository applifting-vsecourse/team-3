import { Config } from '@/shared/config/config.service';
import { CanActivate, Injectable, NotFoundException } from '@nestjs/common';

/**
 * Tarify, payments and topping exist only with `PREMIUM_ENABLED=true` (#354). Off, their
 * routes are 404 like any route that doesn't exist, so nothing about plans leaks.
 */
@Injectable()
export class PremiumEnabledGuard implements CanActivate {
  constructor(private readonly config: Config) {}

  canActivate(): boolean {
    if (!this.config.premiumEnabled)
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Nenalezeno.',
      });
    return true;
  }
}
