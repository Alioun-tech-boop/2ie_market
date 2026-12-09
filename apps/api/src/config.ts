import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
try {
  process.loadEnvFile(join(here, '..', '.env'))
} catch {
  // En production, les variables sont fournies par l'environnement.
}

const jwtSecret = process.env.JWT_SECRET
if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error('JWT_SECRET doit contenir au moins 32 caractères.')
}

const nodeEnv = process.env.NODE_ENV ?? 'development'
const frontendUrl = process.env.FRONTEND_URL ?? 'http://localhost:5173'
const frontendUrls = [...new Set([frontendUrl].map((value) => {
  try { return new URL(value.trim()).origin } catch { return null }
}).filter((value): value is string => value !== null))]
if (nodeEnv === 'production' && (frontendUrls.length !== 1 || !frontendUrls[0]?.startsWith('https://'))) {
  throw new Error('FRONTEND_URL doit être une URL HTTPS valide en production.')
}
const secureCookies = nodeEnv === 'production' || frontendUrls.some((origin) => origin.startsWith('https://'))

export const config = {
  databaseUrl: process.env.DATABASE_URL ?? '',
  jwtSecret,
  frontendUrl,
  frontendUrls,
  port: Number(process.env.PORT ?? process.env.API_PORT ?? 3000),
  nodeEnv,
  secureCookies,
  uploadsDir: join(here, '..', 'uploads'),
  supabaseUrl: process.env.SUPABASE_URL?.replace(/\/+$/, '') ?? '',
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
  supabaseStorageBucket: process.env.SUPABASE_STORAGE_BUCKET ?? '2ie-market-media',
  supabasePrivateBucket: process.env.SUPABASE_PRIVATE_BUCKET ?? '2ie-market-private',
  reviewsEnabled: process.env.REVIEWS_ENABLED === 'true',
  maxPhotoBytes: 2 * 1024 * 1024,
  maxPhotosPerListing: 6,
  webPushPublicKey: process.env.WEB_PUSH_PUBLIC_KEY ?? '',
  webPushPrivateKey: process.env.WEB_PUSH_PRIVATE_KEY ?? '',
  webPushSubject: process.env.WEB_PUSH_SUBJECT ?? '',
  internalCronSecret: process.env.INTERNAL_CRON_SECRET ?? '',
  saspayApiKey: process.env.SASPAY_API_KEY ?? '',
  saspayWebhookSecret: process.env.SASPAY_WEBHOOK_SECRET ?? '',
  saspayBaseUrl: (process.env.SASPAY_BASE_URL ?? 'https://sandbox-api.saspay.me').replace(/\/+$/, ''),
  // Brevo is preferred when configured; Resend remains available during migration.
  brevoApiKey: process.env.BREVO_API_KEY ?? '',
  resendApiKey: process.env.RESEND_API_KEY ?? '',
  emailFrom: process.env.EMAIL_FROM ?? 'Studify <onboarding@resend.dev>',
}
