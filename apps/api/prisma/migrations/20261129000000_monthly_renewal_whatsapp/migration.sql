ALTER TABLE "merchant_subscription_payments"
  ALTER COLUMN "proof_path" DROP NOT NULL,
  ALTER COLUMN "amount" SET DEFAULT 500;

INSERT INTO "meeting_points" ("id", "site", "label", "description", "is_active", "created_at", "updated_at")
VALUES ('44444444-4444-4444-8444-444444444444', 'KAMBOINSIN', 'Paillote',
  'Point de rendez-vous à la Paillote du campus de Kamboinsin.', TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO UPDATE SET "site" = EXCLUDED."site", "label" = EXCLUDED."label",
  "description" = EXCLUDED."description", "is_active" = TRUE, "updated_at" = CURRENT_TIMESTAMP;
