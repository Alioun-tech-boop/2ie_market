-- Optional SasPay checkout for orders placed at stores explicitly enabled by an administrator.
ALTER TABLE "stores"
  ADD COLUMN "requires_saspay_for_orders" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "order_groups"
  ADD COLUMN "payment_status" VARCHAR(20) NOT NULL DEFAULT 'NOT_REQUIRED',
  ADD COLUMN "saspay_session_id" VARCHAR(120),
  ADD COLUMN "provider_transaction_id" VARCHAR(120),
  ADD COLUMN "checkout_url" VARCHAR(1000);

CREATE UNIQUE INDEX "order_groups_saspay_session_id_key"
  ON "order_groups"("saspay_session_id");
CREATE UNIQUE INDEX "order_groups_provider_transaction_id_key"
  ON "order_groups"("provider_transaction_id");

ALTER TABLE "order_groups"
  ADD CONSTRAINT "order_groups_payment_status_check"
  CHECK ("payment_status" IN ('NOT_REQUIRED', 'PENDING', 'PAID', 'FAILED'));
