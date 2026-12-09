# SasPay sandbox verification

## Safety boundary

- Automated provider tests replace `fetch`; they do not contact SasPay and cannot debit a wallet.
- Never point a test database at the production Supabase project.
- Never copy production users, phone numbers, orders, or inventory into a test environment.
- Never run a sandbox checkout against the production database: checkout creation reserves inventory and persists provider session identifiers.
- Keep `SASPAY_BASE_URL=https://sandbox-api.saspay.me` and use sandbox-only API and webhook credentials.

## Existing automated tests

Run from the repository root:

```sh
npm run test -w @2ie/api
```

The `apps/api/src/lib/saspay.test.ts` tests verify the sandbox API host, XOF/BF payload, provider response validation, invalid checkout URL rejection, timeout uncertainty, and no automatic retry. These tests mock network requests.

The webhook HMAC/replay-window tests are in `apps/api/src/lib/saspayWebhookSecurity.test.ts`.

## Validation Render service setup

The existing Render validation resources are:

- Web service: `studify-payment-validation` (`srv-dccgaba9lscs7386hk2g`), Frankfurt, Free.
- Dedicated PostgreSQL: `studify-payment-validation-db` (`dpg-dccgfsmc6qcc73dm94p0-a`), Frankfurt, Free.
- The PostgreSQL database currently has **zero public tables**.
- The web service is suspended and its current start command is a placeholder HTTP server, not the Studify API.
- Its only directly listed environment variable is `DATABASE_URL`. Its destination has not been verified, so do not start the API yet.

In the Render Dashboard, open the validation web service, then Environment:

1. Set `DATABASE_URL` using Render's **From Database** selector and choose only `studify-payment-validation-db`'s **Internal Database URL**. Do not paste the production Supabase URL.
2. Add protected variables: `JWT_SECRET` (random, at least 32 characters), `FRONTEND_URL=https://studify-bf.netlify.app`, `SASPAY_BASE_URL=https://sandbox-api.saspay.me`, and sandbox-only `SASPAY_API_KEY` and `SASPAY_WEBHOOK_SECRET`.
3. Do not add production SasPay credentials, production database credentials, or production Supabase credentials.
4. Set the service Build Command to:

```sh
npm ci --include=dev && npm run prisma:generate -w @2ie/api && npm run build -w @2ie/api
```

5. Set the Start Command to:

```sh
npm run start -w @2ie/api
```

The API package's `prestart` lifecycle runs `prisma migrate deploy` and `prisma/seed.ts --bootstrap-only`. The bootstrap-only seed does not create demo shops/listings; it only creates an admin if `ADMIN_EMAIL` and `ADMIN_PASSWORD` are both configured. Do not configure those admin variables for this checkout test.

Only after verifying that the service's `DATABASE_URL` is linked to the dedicated empty validation database should the service be resumed. The first startup will apply Prisma migrations to that database.

The current available Render management integration can inspect service settings and variable names but cannot link a database variable using Render's From Database reference or edit the existing service's build/start commands. These dashboard steps are therefore required before resuming.

## Test fixture and full transaction prerequisites

A real provider sandbox checkout also requires:
1. A verified synthetic test client.
2. An approved test merchant, with its store configured as `requiresSasPayForOrders=true`.
3. A dedicated published listing with available quantity.
4. A synthetic phone number accepted by the provider sandbox and a controlled test email.

Do not copy real user, merchant, listing, phone, or inventory data into validation.

## Expected end-to-end assertions

1. The test client adds the dedicated listing to its cart and submits checkout.
2. The API calculates the amount from database prices, creates a pending order group, and requests one SasPay sandbox checkout session.
3. The session ID and checkout URL are persisted; the URL must be HTTPS on a trusted SasPay-owned host.
4. A valid signed sandbox webhook with the exact amount and order metadata confirms the order exactly once.
5. Replaying the callback does not duplicate ledger entries, notifications, or stock changes.
6. A mismatched amount, invalid signature, stale timestamp, or unknown order is rejected.
7. A definitive provider failure cancels the pending order and restores stock. An ambiguous timeout keeps the reservation pending for reconciliation.

## Cleanup

After the provider dashboard and validation database agree on the final sandbox status, delete only records carrying a unique test reference prefix, and only from the isolated validation database. Never run broad cleanup SQL against production.
