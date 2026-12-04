import { ApiProperty } from '@nestjs/swagger';

/** POST /reports' answer (#67): whether this reporter's open report of the target was there. */
export class ReportResultDto {
  @ApiProperty({
    description:
      'True when the reporter already has an open report of this target: nothing new was written, the dialog says the superadmin is on it',
  })
  hasOpenReport!: boolean;
}
