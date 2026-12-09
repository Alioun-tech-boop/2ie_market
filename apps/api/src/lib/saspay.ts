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
    // Une réponse illisible ne permet pas de savoir si le fournisseur a créé la session.
    throw new HttpError(502, 'SASPAY_CHECKOUT_UNCERTAIN', 'La réponse de SasPay est illisible et la création de session est incertaine. Ne relancez pas le paiement.')
  }
  if (!response.ok) {
    if (response.status === 408 || response.status >= 500) {
      throw new HttpError(502, 'SASPAY_CHECKOUT_UNCERTAIN', 'SasPay a rencontré une erreur après réception de la demande. Vérifiez le statut avant de recommencer.')
    }
    throw new HttpError(502, 'SASPAY_CHECKOUT_FAILED', result.error?.message || 'SasPay a refusé la création de la session de paiement.')
  }
  if (result.success !== true || !result.data?.id || !result.data.checkout_url) {
    throw new HttpError(502, 'SASPAY_CHECKOUT_UNCERTAIN', 'SasPay n’a pas retourné les informations attendues. Vérifiez le statut avant de recommencer.')
  }
  let checkout: URL
  try { checkout = new URL(result.data.checkout_url) } catch {
    throw new HttpError(502, 'SASPAY_CHECKOUT_URL_INVALID', 'SasPay a retourné un lien de paiement invalide.')
  }
  if (checkout.protocol !== 'https:' || !(checkout.hostname === 'saspay.me' || checkout.hostname.endsWith('.saspay.me'))) {
    // L'identifiant de session existe : ne pas libérer les réservations tant que
    // le statut de cette session fournisseur n'a pas été rapproché.
    throw new HttpError(502, 'SASPAY_CHECKOUT_UNCERTAIN', 'SasPay a créé une session mais retourné un lien non fiable. Contactez le support avant toute nouvelle tentative.')
  }
  return { sessionId: result.data.id, checkoutUrl: checkout.toString() }
}
