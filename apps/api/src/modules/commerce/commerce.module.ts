import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AdminAffiliatesController, AffiliateController } from './affiliates.controller';
import { AffiliatesService } from './affiliates.service';
import { ConsentController } from './consent.controller';
import { BusinessController } from './business.controller';
import { BusinessService } from './business.service';
import { CartController } from './cart.controller';
import { CartService } from './cart.service';
import { CommerceController } from './commerce.controller';
import { CommerceService } from './commerce.service';
import { CouponsController } from './coupons.controller';
import { CouponsService } from './coupons.service';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';
import { EarningsController } from './earnings.controller';
import { EarningsService } from './earnings.service';
import { GiftMailer } from './gift-mailer';
import { GiftsController } from './gifts.controller';
import { GiftsService } from './gifts.service';
import { RegionalPricesController } from './regional-prices.controller';
import { RegionalPricesService } from './regional-prices.service';
import { PayoutsController, PayoutWebhookController, TransactionsController } from './payouts.controller';
import { PayoutsService } from './payouts.service';
import { PriceTiersController } from './price-tiers.controller';
import { PriceTiersService } from './price-tiers.service';
import { PromotionsController } from './promotions.controller';
import { PromotionsService } from './promotions.service';
import { RevenueShareController } from './revenue-share.controller';
import { RevenueShareService } from './revenue-share.service';
import { RenewalsService } from './renewals.service';
import { SubscriptionIncomeService } from './subscription-income.service';
import { AdminSubscriptionsController, ProgramsController, SubscriptionController } from './subscriptions.controller';
import { SubscriptionsService } from './subscriptions.service';
import { WishlistController } from './wishlist.controller';
import { WishlistService } from './wishlist.service';

@Module({
  imports: [AuthModule, NotificationsModule],
  controllers: [CommerceController, CartController, RevenueShareController, EarningsController, PayoutsController, TransactionsController, PayoutWebhookController, PriceTiersController, DashboardController, CouponsController, PromotionsController, WishlistController, SubscriptionController, ProgramsController, AdminSubscriptionsController, GiftsController, RegionalPricesController, BusinessController, AffiliateController, AdminAffiliatesController, ConsentController],
  providers: [CommerceService, CartService, RevenueShareService, EarningsService, PayoutsService, PriceTiersService, DashboardService, CouponsService, PromotionsService, WishlistService, SubscriptionIncomeService, RenewalsService, SubscriptionsService, GiftMailer, GiftsService, RegionalPricesService, BusinessService, AffiliatesService],
  exports: [CommerceService, RenewalsService],
})
export class CommerceModule {}
