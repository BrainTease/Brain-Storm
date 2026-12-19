import type {
  ISODateString,
  AdminDashboardQuery,
  AdminAggregationQuery,
  ExportQuery,
} from '@brain-storm/types';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsDateString, IsNumber, Min, Max, IsIn } from 'class-validator';

export class AdminDashboardQueryDto implements Partial<
  Pick<AdminDashboardQuery, 'startDate' | 'endDate'>
> {
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  startDate?: ISODateString;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endDate?: ISODateString;
}

export class AdminAggregationQueryDto
  extends AdminDashboardQueryDto
  implements Partial<Pick<AdminAggregationQuery, 'startDate' | 'endDate' | 'days'>>
{
  @ApiPropertyOptional({ default: 30 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(365)
  days?: number = 30;
}

export class ExportQueryDto
  extends AdminDashboardQueryDto
  implements Partial<Pick<ExportQuery, 'startDate' | 'endDate' | 'metric' | 'format'>>
{
  @ApiPropertyOptional()
  @IsOptional()
  metric?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['csv', 'json'])
  format?: 'csv' | 'json';
}
