import { AccountService } from '@/modules/account/services/account.service';
import {
  BetterAuth,
  InjectBetterAuth,
} from '@/shared/auth/providers/better-auth.provider';
import { getSessionFromRequest } from '@/shared/auth/utils/get-session-from-request';
import {
  BadRequestException,
  Body,
  Controller,
  Post,
  Req,
  UnauthorizedException,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';
import { ConfirmAgeDto } from './dto/confirm-age.dto';

/** Only the signed-in account can confirm its age; the timestamp is server generated. */
@ApiTags('account')
@ApiCookieAuth()
@Controller('me')
export class AgeConfirmationController {
  constructor(
    @InjectBetterAuth private readonly auth: BetterAuth,
    private readonly account: AccountService,
  ) {}

  @Post('confirm-age')
  @ApiOperation({
    summary: 'Confirm the signed-in account holder is at least 18',
  })
  @ApiResponse({ status: 201, description: 'Age confirmed' })
  @ApiResponse({ status: 400, description: 'Confirmation is required' })
  @ApiResponse({ status: 401, description: 'Not signed in' })
  @UsePipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      exceptionFactory: (): BadRequestException =>
        new BadRequestException({
          code: 'AGE_CONFIRMATION_REQUIRED',
          message: 'Potvrď, že ti je alespoň 18 let.',
        }),
    }),
  )
  async confirm(
    @Req() request: Request,
    @Body() input: ConfirmAgeDto,
  ): Promise<{ confirmed: true }> {
    const session = await getSessionFromRequest(request, this.auth);
    if (!session)
      throw new UnauthorizedException({
        code: 'UNAUTHENTICATED',
        message: 'Přihlas se.',
      });
    // Idempotent: the repository keeps the original time on repeated requests.
    await this.account.confirmAge(session.user.id);
    return { confirmed: input.ageConfirmed };
  }
}
