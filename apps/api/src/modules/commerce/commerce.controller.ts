import { Controller, Get } from '@nestjs/common';
import { CommerceService } from './commerce.service';

@Controller('commerce')
export class CommerceController {
  constructor(private readonly commerceService: CommerceService) {}

  @Get('status')
  status() {
    return { module: 'commerce', ready: false };
  }
}
