import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';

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
    description:
      'Ukazovat mě v Najdi parťáka (PO 29. 11.): on by default; left out keeps what the profile has',
  })
  // null is refused, not taken for „left out“: only true or false is a choice
  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  partnerDiscoverable?: boolean;
}

export class OnboardingResultDto {
  @ApiProperty()
  onboardingCompletedAt!: Date;

  @ApiProperty({ type: String, nullable: true })
  localitySlug!: string | null;

  @ApiProperty()
  hasInterests!: boolean;
}
