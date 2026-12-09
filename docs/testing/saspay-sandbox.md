# SasPay sandbox verification

## Safety boundary

- Automated provider tests replace `fetch`; they do not contact SasPay and cannot debit a wallet.
- Never point a test database at the production Supabase project.
- Never copy production users, phone numbers, orders, or inventory into a test environment.
- Never run a sandbox checkout against the production database: checkout creation reserves inventory and persists provider session identifiers.
- Keep `SASPAY_BASE_URL=https://sandbox-api.saspay.me` and use sandbox-only API and webhook credentials.

## Automated tests already in the API

Run from the repository root:

```sh
npm run test -w @2ie/api
```

The `apps/api/src/lib/saspay.test.ts` tests verify the sandbox API host, XOF/BF payload, provider response validation, invalid checkout URL rejection, timeout uncertainty, and no automatic retry. These tests mock network requests.

The webhook HMAC/replay-window tests are in `apps/api/src/lib/saspayWebhookSecurity.test.ts`.

## Full transaction test prerequisites

A real provider sandbox checkout requires:
1. An isolated PostgreSQL database, separate from production Supabase, with the current Prisma migrations applied.
2. A separate validation API service connected only to that database.
3. Sandbox-only `SASPAY_API_KEY` and `SASPAY_WEBHOOK_SECRET` configured as protected environment variables on that validation service.
4. A verified test client, an approved test merchant, and a dedicated published listing with quantity reserved for testing.
5. The test merchant store configured with `requiresSasPayForOrders=true`.
6. A synthetic phone number and controlled test email accepted by the provider sandbox.

Do not place sandbox keys in source control, chat, or build logs.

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
