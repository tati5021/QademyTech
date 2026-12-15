import { Module } from '@nestjs/common';
import { CatalogController } from './catalog.controller';
import { CatalogService } from './catalog.service';
import { CourseSearch } from './course-search';

@Module({
  controllers: [CatalogController],
  providers: [CatalogService, CourseSearch],
  exports: [CatalogService],
})
export class CatalogModule {}
