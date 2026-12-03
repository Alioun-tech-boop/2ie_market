import { config } from '../config'

interface SendTransactionalEmail {
  to: string
  subject: string
  text: string
  html: string
}

function parseSender(value: string): { name: string; email: string } {
  const match = value.match(/^\s*(.*?)\s*<([^<>]+)>\s*$/)
  if (match) return { name: match[1].trim() || 'Studify', email: match[2].trim() }
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) {
    return { name: 'Studify', email: value.trim() }
  }
  throw new Error('EMAIL_FROM must be a verified sender, e.g. Studify <verified@your-address.com>')
}

export async function sendTransactionalEmail(message: SendTransactionalEmail): Promise<void> {
  if (!config.brevoApiKey) throw new Error('BREVO_API_KEY is not configured')
  if (!config.emailFrom) throw new Error('EMAIL_FROM is not configured')

  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': config.brevoApiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      sender: parseSender(config.emailFrom),
      to: [{ email: message.to }],
      subject: message.subject,
      textContent: message.text,
      htmlContent: message.html,
    }),
    signal: AbortSignal.timeout(10_000),
  })

  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new Error(`Brevo rejected email (${response.status}): ${detail.slice(0, 500)}`)
  }
}
