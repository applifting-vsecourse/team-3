import { EVENT_LEVELS, EventLevel } from '@/modules/event/domain/event';
import { LAST_STORABLE_TIME } from '@/modules/event/domain/event-dates';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  Validate,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

export const EVENT_TITLE_MAX_LENGTH = 120;
export const EVENT_DESCRIPTION_MAX_LENGTH = 2000;
export const EVENT_ADDRESS_MAX_LENGTH = 200;
export const EVENT_MAX_PARTICIPANTS = 500;
/** „Co s sebou“ (#543): a short line, not a second description. */
export const WHAT_TO_BRING_MAX_LENGTH = 200;
/** A price per person in CZK (#543); a sanity cap, not a business rule. */
export const EVENT_MAX_PRICE_CZK = 100_000;
export const APPROVAL_MODES = ['open', 'approval'] as const;
/** A group's event (B-055): public, or only for the group's members. */
export const GROUP_EVENT_VISIBILITIES = ['public', 'members'] as const;

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

@ValidatorConstraint({ name: 'maxNotBelowMin' })
class MaxNotBelowMin implements ValidatorConstraintInterface {
  validate(max: number, args: ValidationArguments): boolean {
    const { minParticipants } = args.object as CreateEventDto;
    return typeof minParticipants !== 'number' || max >= minParticipants;
  }

  defaultMessage(): string {
    return 'maxParticipants must not be lower than minParticipants';
  }
}

@ValidatorConstraint({ name: 'offAppWithinMax' })
class OffAppWithinMax implements ValidatorConstraintInterface {
  validate(offAppCount: number, args: ValidationArguments): boolean {
    const { maxParticipants } = args.object as CreateEventDto;
    return (
      typeof maxParticipants !== 'number' || offAppCount <= maxParticipants
    );
  }

  defaultMessage(): string {
    return 'offAppCount must not be higher than maxParticipants';
  }
}

@ValidatorConstraint({ name: 'endsAfterStart' })
class EndsAfterStart implements ValidatorConstraintInterface {
  validate(endsAt: unknown, args: ValidationArguments): boolean {
    const { startsAt } = args.object as { startsAt?: unknown };
    // a missing, non-string or unreadable date is IsDateString's and
    // ParsableDate's to report (Date.parse of an object can even throw)
    if (typeof startsAt !== 'string' || typeof endsAt !== 'string') return true;
    const start = Date.parse(startsAt);
    const end = Date.parse(endsAt);
    return Number.isNaN(start) || Number.isNaN(end) || end > start;
  }

  defaultMessage(): string {
    return 'endsAt must be after startsAt';
  }
}

/**
 * validator.js's ISO 8601 also takes week dates („2027-W10-3“) and a decimal
 * comma („…T18:00:00,5Z“), which `new Date` can't read: such a date reached
 * the database as an Invalid Date and failed with a 500 instead of a 400.
 * `Date.parse` is the parser `new Date` uses. A start or end that is the year
 * 10000 in UTC (e.g. „9999-12-31T23:30:00-01:00“) can't be stored either.
 */
@ValidatorConstraint({ name: 'parsableDate' })
export class ParsableDate implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    if (typeof value !== 'string') return false;
    const time = Date.parse(value);
    return !Number.isNaN(time) && time <= LAST_STORABLE_TIME;
  }

  defaultMessage(args: ValidationArguments): string {
    return `${args.property} must be a date and time like 2026-11-02T17:00:00Z`;
  }
}

/**
 * The practical facts (#543), the same in POST and PATCH: each optional, null
 * (or an empty „Co s sebou“) means not given. In PATCH a missing field keeps
 * the stored value and null clears it.
 */
export class EventPracticalInfoDto {
  @ApiPropertyOptional({
    type: Number,
    minimum: 0,
    maximum: EVENT_MAX_PRICE_CZK,
    nullable: true,
    example: 120,
    description:
      'CZK per person, a whole number; 0 = free, null = not given (never shown as free)',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(EVENT_MAX_PRICE_CZK)
  priceCzk?: number | null;

  @ApiPropertyOptional({
    enum: EVENT_LEVELS,
    nullable: true,
    description: 'Who the event is for; null = not given',
  })
  @IsOptional()
  @IsIn(EVENT_LEVELS)
  level?: EventLevel | null;

  @ApiPropertyOptional({
    type: String,
    maxLength: WHAT_TO_BRING_MAX_LENGTH,
    nullable: true,
    example: 'Sálová obuv, pití',
    description: '„Co s sebou“; null or an empty string = not given',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(WHAT_TO_BRING_MAX_LENGTH)
  whatToBring?: string | null;
}

/**
 * POST /events (B-021). The organizer is never part of the body: it is the
 * signed-in user, and the controller's `forbidNonWhitelisted` turns an
 * `organizerUserId` here into a 400.
 */
export class CreateEventDto extends EventPracticalInfoDto {
  @ApiProperty({ maxLength: EVENT_TITLE_MAX_LENGTH })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(EVENT_TITLE_MAX_LENGTH)
  title!: string;

  @ApiPropertyOptional({ maxLength: EVENT_DESCRIPTION_MAX_LENGTH })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(EVENT_DESCRIPTION_MAX_LENGTH)
  description?: string;

  @ApiProperty({ description: 'An activity from GET /activities' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  activityId!: string;

  @ApiProperty({ description: 'A locality from GET /localities' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  localityId!: string;

  // IsLatitude/IsLongitude also accept a numeric string, which the database
  // would refuse with a 500; a number is required
  @ApiProperty({ example: 50.0928, description: 'The place picked on the map' })
  @IsNumber()
  @IsLatitude()
  lat!: number;

  @ApiProperty({ example: 14.4508 })
  @IsNumber()
  @IsLongitude()
  lng!: number;

  @ApiProperty({ example: 'Herna Karlín, Křižíkova 52, Praha 8' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(EVENT_ADDRESS_MAX_LENGTH)
  address!: string;

  @ApiProperty({
    type: String,
    format: 'date-time',
    description: 'Must be in the future',
  })
  @IsDateString({ strict: true })
  @Validate(ParsableDate)
  startsAt!: string;

  @ApiPropertyOptional({ type: String, format: 'date-time' })
  @IsOptional()
  @IsDateString({ strict: true })
  @Validate(ParsableDate)
  @Validate(EndsAfterStart)
  endsAt?: string;

  @ApiProperty({ minimum: 1, example: 4 })
  @IsInt()
  @Min(1)
  @Max(EVENT_MAX_PARTICIPANTS)
  minParticipants!: number;

  @ApiPropertyOptional({
    minimum: 1,
    example: 8,
    nullable: true,
    description: 'Left out or null: no maximum (PO 26. 11.)',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(EVENT_MAX_PARTICIPANTS)
  @Validate(MaxNotBelowMin)
  maxParticipants?: number | null;

  @ApiPropertyOptional({
    minimum: 0,
    default: 0,
    example: 3,
    description:
      'People going outside the app (#556): they count to min and max, so at most maxParticipants',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(EVENT_MAX_PARTICIPANTS)
  @Validate(OffAppWithinMax)
  offAppCount?: number;

  @ApiProperty({
    enum: APPROVAL_MODES,
    description: 'open: joining is immediate; approval: the organizer approves',
  })
  @IsIn(APPROVAL_MODES)
  approvalMode!: (typeof APPROVAL_MODES)[number];

  @ApiPropertyOptional({
    default: false,
    description:
      'An e-mail to the organizer for each sign-up to an open event (#86); the upozornění in the app comes always',
  })
  @IsOptional()
  @IsBoolean()
  emailOnJoin?: boolean;

  @ApiPropertyOptional({
    description:
      "A group the user is an admin of (B-055): the event is the group's, with the group's activity",
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  groupId?: string;

  @ApiPropertyOptional({
    enum: GROUP_EVENT_VISIBILITIES,
    default: 'public',
    description:
      "members: only the group's members see the event and join it; only with groupId",
  })
  @IsOptional()
  @IsIn(GROUP_EVENT_VISIBILITIES)
  visibility?: (typeof GROUP_EVENT_VISIBILITIES)[number];

  @ApiPropertyOptional({
    description:
      'For a members-only event preselected with Plus: refuse with 409 if it would spend a free event instead',
  })
  @IsOptional()
  @IsBoolean()
  requirePlusForMembersOnly?: boolean;

  @ApiPropertyOptional({
    description:
      '„Dát vědět lidem z minula“ (QA-A062): a past event the user runs, whose participants hear of this one (upozornění and e-mail). Only from „Zopakovat akci“',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  notifyPastOf?: string;
}
