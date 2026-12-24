import { Body, Controller, Delete, Get, Param, Post, Put, Req } from '@nestjs/common';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsInt, IsString, MaxLength, ValidateNested } from 'class-validator';
import { SessionService, type HttpRequest } from '../auth/session.service';
import { requireFinance } from '../auth/staff';
import { RegionalPricesService } from './regional-prices.service';

class RegionalPriceDto {
  @IsInt() standardMinor!: number;
  @IsInt({ message: 'Give each price in whole rupees.' }) priceMinor!: number;
}
/** A region; regionProblems says what is wrong with it, by field. */
class PriceRegionDto {
  @IsString() @MaxLength(200) name!: string;
  @IsArray() @ArrayMaxSize(300) @IsString({ each: true }) @MaxLength(2, { each: true }) countries!: string[];
  @IsArray() @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => RegionalPriceDto) prices!: RegionalPriceDto[];
}

/** Admin › Regional prices (FR-PAY-013): finance and super admins. */
@Controller('admin/regional-prices')
export class RegionalPricesController {
  constructor(
    private readonly regions: RegionalPricesService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  async read(@Req() req: HttpRequest) {
    await requireFinance(this.sessions, req);
    return this.regions.board();
  }

  @Post()
  async add(@Req() req: HttpRequest, @Body() body: PriceRegionDto) {
    return this.regions.save(await requireFinance(this.sessions, req), null, body);
  }

  @Put(':id')
  async change(@Req() req: HttpRequest, @Param('id') id: string, @Body() body: PriceRegionDto) {
    return this.regions.save(await requireFinance(this.sessions, req), id, body);
  }

  @Delete(':id')
  async remove(@Req() req: HttpRequest, @Param('id') id: string) {
    return this.regions.remove(await requireFinance(this.sessions, req), id);
  }
}
