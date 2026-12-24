import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CatalogController } from './catalog.controller';
import { CatalogService } from './catalog.service';
import { CourseSearch } from './course-search';
import { ExchangeRatesService } from './exchange-rates.service';
import { RecommendationsService } from './recommendations.service';
import { SiteContentController } from './site-content.controller';
import { SiteContentService } from './site-content.service';

@Module({
  imports: [AuthModule],
  controllers: [CatalogController, SiteContentController],
  providers: [CatalogService, CourseSearch, ExchangeRatesService, RecommendationsService, SiteContentService],
  exports: [CatalogService],
})
export class CatalogModule {}
