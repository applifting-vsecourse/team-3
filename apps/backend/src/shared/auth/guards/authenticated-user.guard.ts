import {
  BetterAuth,
  InjectBetterAuth,
} from '@/shared/auth/providers/better-auth.provider';
import { getSessionFromRequest } from '@/shared/auth/utils/get-session-from-request';
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

@Injectable()
export class AuthenticatedUserGuard implements CanActivate {
  /** Whether the account must have confirmed it is 18 or older (SignedInUserGuard: no). */
  protected readonly requiresAge: boolean = true;

  constructor(@InjectBetterAuth private readonly betterAuth: BetterAuth) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();

    const session = await getSessionFromRequest(request, this.betterAuth);

    if (!session) {
      // 401: the caller is not signed in (403 would mean "signed in but not allowed")
      throw new UnauthorizedException({
        code: 'UNAUTHENTICATED',
        message: 'Přihlas se.',
      });
    }

    if (this.requiresAge && !session.user.ageConfirmedAt) {
      throw new ForbiddenException({
        code: 'AGE_CONFIRMATION_REQUIRED',
        message: 'Nejdřív potvrď, že ti je alespoň 18 let.',
      });
    }

    request.session = session;
    return true;
  }
}

/**
 * Signed in, whether or not the age is confirmed (QA-A245): only for what the owner may always
 * do with their account — see what deleting it does, download its data, delete it (GDPR art.
 * 17, 20). Someone under 18 who signed in with Google can then remove the account instead of
 * confirming an age they aren't.
 */
@Injectable()
export class SignedInUserGuard extends AuthenticatedUserGuard {
  protected override readonly requiresAge = false;
}
