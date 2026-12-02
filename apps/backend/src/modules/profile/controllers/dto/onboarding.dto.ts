import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { BIO_MAX_LENGTH, UpdateProfileDto } from './update-profile.dto';

export class CompleteOnboardingDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  homeLocalityId!: string;

  @ApiProperty({ type: [String], minItems: 1, maxItems: 3 })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(3)
  @ArrayUnique()
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @MaxLength(100, { each: true })
  interestIds!: string[];

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: BIO_MAX_LENGTH,
  })
  @IsOptional()
  @IsString()
  @MaxLength(BIO_MAX_LENGTH, {
    message: `Napiš o sobě nejvýš ${BIO_MAX_LENGTH} znaků.`,
  })
  bio?: string | null;

  @ApiPropertyOptional({
    description:
      'Ukazovat mě v Najdi parťáka (PO 29. 11.): on by default; left out keeps what the profile has',
  })
  // null is refused, not taken for „left out“: only true or false is a choice
  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  partnerDiscoverable?: boolean;
}

// #346: the wizard offers the nickname, not the first name and surname
export class OnboardingProfileDto extends OmitType(UpdateProfileDto, [
  'homeLocalityId',
  'interestIds',
  'firstName',
  'lastName',
] as const) {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  homeLocalityId!: string;

  @ApiProperty({ type: [String], minItems: 1, maxItems: 50 })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ArrayUnique()
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @MaxLength(100, { each: true })
  interestIds!: string[];
}

export class OnboardingResultDto {
  @ApiProperty()
  onboardingCompletedAt!: Date;

  @ApiProperty({ type: String, nullable: true })
  localitySlug!: string | null;

  @ApiProperty()
  hasInterests!: boolean;

  @ApiProperty({ description: 'The nickname as saved (#346)' })
  nickname!: string;
}
