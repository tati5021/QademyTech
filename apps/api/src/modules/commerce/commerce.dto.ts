import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsIn, IsInt, IsOptional, IsString, Matches, Min, ValidateIf } from 'class-validator';
import { CARD_TYPES, CART_LIMIT, NETBANKING_BANKS, UPI_APPS } from '@qademy/shared';

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ID = /^[A-Za-z0-9_]{1,64}$/;

/** POST /api/cart */
export class CheckoutDto {
  @IsString()
  @Matches(SLUG, { message: 'slug is not a course address' })
  slug!: string;
}

/** A coupon code as typed: the API checks it (FR-PAY-005). */
const COUPON = /^\s*[A-Za-z0-9-]{1,40}\s*$/;

/** POST /api/payments/checkout { slug, coupon? } */
export class BuyDto extends CheckoutDto {
  @IsOptional()
  @IsString()
  @Matches(COUPON, { message: 'coupon is not a coupon code' })
  coupon?: string | null;
}

/** POST /api/payments/coupon { code, slugs }: what a coupon takes off the courses being bought. */
export class CouponCheckDto {
  @IsString()
  @Matches(COUPON, { message: 'That isn’t a coupon code. Check it and try again.' })
  code!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(CART_LIMIT)
  @ArrayUnique()
  @Matches(SLUG, { each: true, message: 'slugs has something that is not a course address' })
  slugs!: string[];
}

/** POST /api/cart/checkout: the courses and total the learner saw. */
export class CartCheckoutDto {
  @IsArray()
  @ArrayMaxSize(CART_LIMIT * 2)
  @ArrayUnique()
  @Matches(SLUG, { each: true, message: 'slugs has something that is not a course address' })
  slugs!: string[];

  @IsInt()
  @Min(0)
  totalMinor!: number;

  @IsOptional()
  @IsString()
  @Matches(COUPON, { message: 'coupon is not a coupon code' })
  coupon?: string | null;
}

/** POST /api/payments/verify: Razorpay Checkout's reply, passed on by the browser. */
export class VerifyDto {
  @IsString()
  @Matches(ID)
  orderId!: string;

  @ValidateIf((o: VerifyDto) => o.razorpaySubscriptionId === undefined)
  @IsString()
  @Matches(/^order_[A-Za-z0-9]{1,40}$/)
  razorpayOrderId?: string;

  /** Instead of the order, for the first payment of an automatic renewal (FR-PAY-008). */
  @IsOptional()
  @IsString()
  @Matches(/^sub_[A-Za-z0-9]{1,40}$/)
  razorpaySubscriptionId?: string;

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

  /** How the test payment is made (Pay only): UPI with an app, a credit or debit card, or net banking with a bank. */
  @ValidateIf((o: SandboxDto) => o.outcome === 'paid')
  @IsIn(['upi', 'card', 'netbanking'])
  method?: 'upi' | 'card' | 'netbanking';

  @ValidateIf((o: SandboxDto) => o.outcome === 'paid' && o.method === 'upi')
  @IsIn(UPI_APPS.map((a) => a.id))
  upiApp?: (typeof UPI_APPS)[number]['id'];

  @ValidateIf((o: SandboxDto) => o.outcome === 'paid' && o.method === 'card')
  @IsIn(CARD_TYPES.map((c) => c.id))
  cardType?: (typeof CARD_TYPES)[number]['id'];

  @ValidateIf((o: SandboxDto) => o.outcome === 'paid' && o.method === 'netbanking')
  @IsIn(NETBANKING_BANKS.map((b) => b.code))
  bank?: (typeof NETBANKING_BANKS)[number]['code'];
}
