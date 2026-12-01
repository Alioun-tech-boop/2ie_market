import { config } from '../config'
import { HttpError } from './errors'

interface CheckoutInput {
  amount: number
  description: string
  customerName: string
  customerEmail: string
  customerPhone?: string
  returnUrl: string
  metadata: Record<string, string>
}

interface SasPayCheckoutResponse {
  success?: boolean
  data?: {
    id?: string
    checkout_url?: string
    status?: string
  }
  error?: { message?: string; code?: string }
}

export async function createSasPayCheckout(input: CheckoutInput) {
  if (!config.saspayApiKey) {
    throw new HttpError(503, 'SASPAY_NOT_CONFIGURED', 'Le paiement en ligne n’est pas encore activé. Réessayez ultérieurement.')
  }
  const base = new URL(config.saspayBaseUrl)
  if (base.protocol !== 'https:' || !['sandbox-api.saspay.me', 'api.saspay.me'].includes(base.hostname)) {
    throw new HttpError(503, 'SASPAY_ENDPOINT_INVALID', 'Configuration SasPay invalide.')
  }
  const payload = {
    amount: input.amount.toFixed(2),
    currency: 'XOF',
    country: 'BF',
    description: input.description,
    customer_name: input.customerName,
    customer_email: input.customerEmail,
    customer_phone: input.customerPhone,
    return_url: input.returnUrl,
    metadata: input.metadata,
  }
  let response: Response
  try {
    // SasPay's checkout-session endpoint does not support Idempotency-Key.
    // Do not automatically retry a timeout: a second POST can create another session.
    response = await fetch(`${base.origin}/api/v1/checkout-sessions/`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.saspayApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(12_000),
    })
  } catch {
    throw new HttpError(502, 'SASPAY_CHECKOUT_UNCERTAIN', 'La réponse de SasPay est incertaine. Ne relancez pas immédiatement le paiement ; contactez le support si le lien n’apparaît pas.')
  }
  let result: SasPayCheckoutResponse
  try {
    result = await response.json() as SasPayCheckoutResponse
  } catch {
    throw new HttpError(502, 'SASPAY_INVALID_RESPONSE', 'SasPay a retourné une réponse illisible.')
  }
  if (!response.ok || result.success !== true || !result.data?.id || !result.data.checkout_url) {
    throw new HttpError(502, 'SASPAY_CHECKOUT_FAILED', result.error?.message || 'SasPay n’a pas pu créer la session de paiement.')
  }
  let checkout: URL
  try { checkout = new URL(result.data.checkout_url) } catch {
    throw new HttpError(502, 'SASPAY_CHECKOUT_URL_INVALID', 'SasPay a retourné un lien de paiement invalide.')
  }
  if (checkout.protocol !== 'https:' || !(checkout.hostname === 'saspay.me' || checkout.hostname.endsWith('.saspay.me'))) {
    throw new HttpError(502, 'SASPAY_CHECKOUT_URL_INVALID', 'Le domaine du lien de paiement SasPay est invalide.')
  }
  return { sessionId: result.data.id, checkoutUrl: checkout.toString() }
}
