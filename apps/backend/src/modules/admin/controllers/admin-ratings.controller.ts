import type { RatingKind } from '@/modules/admin/repositories/rating-moderation.repository';
import { RatingModerationService } from '@/modules/admin/services/rating-moderation.service';
import { User } from '@/shared/auth/decorators/user.decorator';
import { Identity } from '@/shared/auth/domain/identity';
import { AdminGuard } from '@/shared/auth/guards/admin.guard';
import { WriteThrottlerGuard } from '@/shared/rate-limit/rate-limit.guards';
import {
  Body,
  Controller,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { DeleteRatingDto } from './dto/delete-rating.dto';

const RATING_KINDS: readonly RatingKind[] = ['rating', 'participant_rating'];

/**
 * The superadmin's intervention on a reported rating (#71). Behind `AdminGuard` like the rest of
 * `/admin`: 401 without a session, 403 `NOT_ADMIN` for anyone else.
 */
@ApiTags('admin')
@ApiCookieAuth()
@ApiResponse({ status: 401, description: 'Not signed in' })
@ApiResponse({ status: 403, description: 'NOT_ADMIN: not the superadmin' })
@UseGuards(AdminGuard)
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }),
)
@Controller('admin/ratings')
export class AdminRatingsController {
  constructor(private readonly moderation: RatingModerationService) {}

  @Post(':kind/:id/delete')
  @UseGuards(WriteThrottlerGuard)
  @HttpCode(204)
  @ApiOperation({
    summary:
      'Delete a rating with a reason (deletedAt; lists and averages leave it out); written to the history as delete_rating and resolves the rating’s open reports.',
  })
  @ApiParam({ name: 'kind', enum: RATING_KINDS })
  @ApiResponse({ status: 204, description: 'Deleted' })
  @ApiResponse({ status: 400, description: 'Missing or too long reason' })
  @ApiResponse({ status: 404, description: 'No such rating' })
  @ApiResponse({ status: 409, description: 'RATING_ALREADY_DELETED' })
  async delete(
    @Param('kind') kind: string,
    @Param('id') id: string,
    @Body() body: DeleteRatingDto,
    @User() user: Identity,
  ): Promise<void> {
    if (!RATING_KINDS.includes(kind as RatingKind)) {
      throw new NotFoundException({
        code: 'RATING_NOT_FOUND',
        message: 'Hodnocení neexistuje.',
      });
    }
    await this.moderation.deleteRating(
      kind as RatingKind,
      id,
      user.id,
      body.reason,
    );
  }
}
