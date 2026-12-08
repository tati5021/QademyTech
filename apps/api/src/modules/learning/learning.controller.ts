import { Controller, Get } from '@nestjs/common';
import { LearningService } from './learning.service';

@Controller('learning')
export class LearningController {
  constructor(private readonly learningService: LearningService) {}

  @Get('status')
  status() {
    return { module: 'learning', ready: false };
  }
}
