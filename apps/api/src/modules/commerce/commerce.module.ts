import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { CartController } from './cart.controller';
import { CartService } from './cart.service';
import { CommerceController } from './commerce.controller';
import { CommerceService } from './commerce.service';
import { EarningsController } from './earnings.controller';
import { EarningsService } from './earnings.service';
import { PayoutsController, PayoutWebhookController, TransactionsController } from './payouts.controller';
import { PayoutsService } from './payouts.service';
import { RevenueShareController } from './revenue-share.controller';
import { RevenueShareService } from './revenue-share.service';

@Module({
  imports: [AuthModule, NotificationsModule],
  controllers: [CommerceController, CartController, RevenueShareController, EarningsController, PayoutsController, TransactionsController, PayoutWebhookController],
  providers: [CommerceService, CartService, RevenueShareService, EarningsService, PayoutsService],
  exports: [CommerceService],
})
export class CommerceModule {}
