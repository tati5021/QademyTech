import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { CartController } from './cart.controller';
import { CartService } from './cart.service';
import { CommerceController } from './commerce.controller';
import { CommerceService } from './commerce.service';

@Module({
  imports: [AuthModule, NotificationsModule],
  controllers: [CommerceController, CartController],
  providers: [CommerceService, CartService],
  exports: [CommerceService],
})
export class CommerceModule {}
