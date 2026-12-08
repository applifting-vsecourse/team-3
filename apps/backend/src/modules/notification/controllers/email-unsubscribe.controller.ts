import { EmailUnsubscribeService } from '@/modules/notification/services/email-unsubscribe.service';
import { OptionalUserGuard } from '@/shared/auth/guards/optional-user.guard';
import {
  PublicReadThrottlerGuard,
  WriteThrottlerGuard,
} from '@/shared/rate-limit/rate-limit.guards';
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { EmailUnsubscribeResponseDto } from './dto/email-unsubscribe.dto';

/**
 * One-click unsubscribe (QA-A059, RFC 8058): no session, the signed token in the path is the
 * permission. GET only reads, so a link scanner changes nothing; the mail client's button POSTs
 * (`List-Unsubscribe-Post`), the app's page POSTs after a click. Writes are let through without
 * our Origin for the same reason (`sameOriginWrites`): no cookie counts here. The optional
 * session only makes the rate limit count a signed-in user per account, not per IP.
 */
@ApiTags('notifications')
@Controller('email-unsubscribe')
export class EmailUnsubscribeController {
  constructor(private readonly unsubscribe: EmailUnsubscribeService) {}

  @Get(':token')
  @UseGuards(OptionalUserGuard, PublicReadThrottlerGuard)
  @ApiOperation({
    summary:
      'Which e-mails an unsubscribe link is for and whether they go (QA-A059)',
  })
  @ApiResponse({ status: 200, type: EmailUnsubscribeResponseDto })
  @ApiResponse({ status: 404, description: 'UNSUBSCRIBE_LINK_INVALID' })
  state(@Param('token') token: string): Promise<EmailUnsubscribeResponseDto> {
    return this.unsubscribe.state(token);
  }

  @Post(':token')
  @HttpCode(200)
  @UseGuards(OptionalUserGuard, WriteThrottlerGuard)
  @ApiOperation({
    summary:
      'Stop these e-mails: the footer link’s page, or the mail client’s one-click button (RFC 8058)',
    description:
      'Turns off the one e-mail switch the link is for. The body (`List-Unsubscribe=One-Click`) is not needed.',
  })
  @ApiResponse({ status: 200, type: EmailUnsubscribeResponseDto })
  @ApiResponse({ status: 404, description: 'UNSUBSCRIBE_LINK_INVALID' })
  stop(@Param('token') token: string): Promise<EmailUnsubscribeResponseDto> {
    return this.unsubscribe.set(token, false);
  }

  @Delete(':token')
  @UseGuards(OptionalUserGuard, WriteThrottlerGuard)
  @ApiOperation({ summary: '„Vrátit“: these e-mails go again' })
  @ApiResponse({ status: 200, type: EmailUnsubscribeResponseDto })
  @ApiResponse({ status: 404, description: 'UNSUBSCRIBE_LINK_INVALID' })
  restore(@Param('token') token: string): Promise<EmailUnsubscribeResponseDto> {
    return this.unsubscribe.set(token, true);
  }
}
