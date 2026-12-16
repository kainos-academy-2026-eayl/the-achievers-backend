ALTER TABLE "Order" ADD COLUMN "paymentMethod" TEXT NOT NULL DEFAULT 'credit';

CREATE TABLE "StripePayment" (
    "id" UUID PRIMARY KEY,
    "userId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "cartId" UUID NOT NULL,
    "sessionId" TEXT UNIQUE,
    "status" TEXT NOT NULL DEFAULT 'pending' CHECK ("status" IN ('pending', 'paid', 'cancelled', 'expired')),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "subtotalPence" INTEGER NOT NULL,
    "shippingPence" INTEGER NOT NULL,
    "totalPence" INTEGER NOT NULL,
    "addressLine1" TEXT NOT NULL,
    "addressLine2" TEXT,
    "city" TEXT NOT NULL,
    "postcode" TEXT NOT NULL
);

CREATE UNIQUE INDEX "StripePayment_pending_cart" ON "StripePayment"("cartId") WHERE "status" = 'pending';
CREATE INDEX "StripePayment_status_expiresAt_idx" ON "StripePayment"("status", "expiresAt");
CREATE INDEX "StripePayment_userId_idx" ON "StripePayment"("userId");

CREATE TABLE "StripePaymentItem" (
    "id" SERIAL PRIMARY KEY,
    "paymentId" UUID NOT NULL REFERENCES "StripePayment"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "productId" TEXT REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    "productName" TEXT NOT NULL,
    "unitPricePence" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL
);

CREATE INDEX "StripePaymentItem_paymentId_idx" ON "StripePaymentItem"("paymentId");
CREATE INDEX "StripePaymentItem_productId_idx" ON "StripePaymentItem"("productId");
