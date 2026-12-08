import { IsIn, IsString, Matches } from 'class-validator';

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ID = /^[A-Za-z0-9_]{1,64}$/;

/** POST /api/payments/checkout */
export class CheckoutDto {
  @IsString()
  @Matches(SLUG, { message: 'slug is not a course address' })
  slug!: string;
}

/** POST /api/payments/verify: Razorpay Checkout's reply, passed on by the browser. */
export class VerifyDto {
  @IsString()
  @Matches(ID)
  orderId!: string;

  @IsString()
  @Matches(/^order_[A-Za-z0-9]{1,40}$/)
  razorpayOrderId!: string;

  @IsString()
  @Matches(/^pay_[A-Za-z0-9]{1,40}$/)
  razorpayPaymentId!: string;

  @IsString()
  @Matches(/^[0-9a-f]{64}$/i)
  razorpaySignature!: string;
}

/** POST /api/payments/sandbox/complete: the test checkout's Pay or Fail button. */
export class SandboxDto {
  @IsString()
  @Matches(ID)
  orderId!: string;

  @IsIn(['paid', 'failed'])
  outcome!: 'paid' | 'failed';
}
