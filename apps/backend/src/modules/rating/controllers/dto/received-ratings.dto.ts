import { PersonResponseDto } from '@/modules/person/controllers/dto/person.response.dto';
import { toPerson } from '@/modules/person/domain/person-name';
import {
  ReceivedRating,
  ReceivedRatings,
} from '@/modules/rating/domain/received-ratings';
import { ApiProperty } from '@nestjs/swagger';

export class RatingSummaryDto {
  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Rounded to one decimal; null without ratings, not 0',
    example: 4.5,
  })
  average!: number | null;

  @ApiProperty({ example: 6 })
  count!: number;
}

class ReceivedSummaryDto {
  @ApiProperty({ type: RatingSummaryDto })
  event!: RatingSummaryDto;

  @ApiProperty({
    type: RatingSummaryDto,
    description: 'For an event of a group, the stars belong to the group',
  })
  organizer!: RatingSummaryDto;
}

export class ReceivedRatingDto {
  @ApiProperty({
    description: 'The rating, reported as `rating` (POST /reports, #67)',
  })
  id!: string;

  @ApiProperty({
    type: PersonResponseDto,
    description:
      'The participant: who manages the event sees the full name (#346)',
  })
  author!: PersonResponseDto;

  @ApiProperty({ example: 5 })
  eventStars!: number;

  @ApiProperty({ example: 4 })
  organizerStars!: number;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Skvělá parta, příště zase.',
  })
  comment!: string | null;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: Date;

  static fromDomain(
    rating: ReceivedRating,
    close: ReadonlySet<string>,
  ): ReceivedRatingDto {
    return {
      id: rating.id,
      author: toPerson(rating.author, close),
      eventStars: rating.eventStars,
      organizerStars: rating.organizerStars,
      comment: rating.comment,
      updatedAt: rating.updatedAt,
    };
  }
}

/** GET /events/:id/ratings — what the event got from its participants (B-060). */
export class ReceivedRatingsResponseDto {
  @ApiProperty({ type: ReceivedSummaryDto })
  summary!: ReceivedSummaryDto;

  @ApiProperty({
    type: [ReceivedRatingDto],
    description: 'Newest first, without the ones a superadmin deleted',
  })
  ratings!: ReceivedRatingDto[];

  /** `close`: whose full name the viewer sees among the authors (#346). */
  static fromDomain(
    { summary, ratings }: ReceivedRatings,
    close: ReadonlySet<string>,
  ): ReceivedRatingsResponseDto {
    return {
      summary: {
        event: { ...summary.event },
        organizer: { ...summary.organizer },
      },
      ratings: ratings.map((rating) =>
        ReceivedRatingDto.fromDomain(rating, close),
      ),
    };
  }
}
