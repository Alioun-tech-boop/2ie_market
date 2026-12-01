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

const frontendUrl = process.env.FRONTEND_URL ?? 'http://localhost:5173'
// Un seul domaine frontend est autorisé afin de limiter précisément CORS et CSRF.
const frontendUrls = [...new Set([frontendUrl].map((value) => {
  try { return new URL(value.trim()).origin } catch { return null }
}).filter((value): value is string => value !== null))]
const secureCookies = process.env.NODE_ENV === 'production' || frontendUrls.some((origin) => origin.startsWith('https://'))

export const config = {
  databaseUrl: process.env.DATABASE_URL ?? '',
  jwtSecret,
  frontendUrl,
  frontendUrls,
  // Render et les autres plateformes PaaS fournissent PORT. API_PORT reste
  // compatible avec le développement local existant.
  port: Number(process.env.PORT ?? process.env.API_PORT ?? 3000),
  nodeEnv: process.env.NODE_ENV ?? (secureCookies ? 'production' : 'development'),
  secureCookies,
  uploadsDir: join(here, '..', 'uploads'),
  // Le service role key reste exclusivement côté API ; ne jamais l'exposer au frontend.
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
  // SasPay sandbox is the safe default; live mode requires an explicit URL and key.
  saspayApiKey: process.env.SASPAY_API_KEY ?? '',
  saspayWebhookSecret: process.env.SASPAY_WEBHOOK_SECRET ?? '',
  saspayBaseUrl: (process.env.SASPAY_BASE_URL ?? 'https://sandbox-api.saspay.me').replace(/\\/+$/, ''),
}
