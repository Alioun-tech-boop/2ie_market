import { config } from '../config'

interface SendTransactionalEmail {
  to: string
  subject: string
  text: string
  html: string
}

function parseBrevoSender(value: string): { name: string; email: string } {
  const match = value.match(/^\\s*(.*?)\\s*<([^<>]+)>\\s*$/)
  if (match) {
    const email = match[2].trim()
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
      throw new Error('EMAIL_FROM must contain a valid verified sender email')
    }
    return { name: match[1].trim() || 'Studify', email }
  }
  const email = value.trim()
  if (/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) return { name: 'Studify', email }
  throw new Error('EMAIL_FROM must be a verified sender, e.g. Studify <verified@your-domain.com>')
}

export async function sendTransactionalEmail(message: SendTransactionalEmail): Promise<void> {
  const signal = AbortSignal.timeout(10_000)

  if (config.brevoApiKey) {
    if (!config.emailFrom) throw new Error('EMAIL_FROM is not configured for Brevo')
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': config.brevoApiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        sender: parseBrevoSender(config.emailFrom),
        to: [{ email: message.to }],
        subject: message.subject,
        textContent: message.text,
        htmlContent: message.html,
      }),
      signal,
    })

    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      throw new Error(`Brevo rejected email (${response.status}): ${detail.slice(0, 500)}`)
    }
    return
  }

  // Keep the existing provider operational until Brevo is configured and tested.
  if (!config.resendApiKey) {
    throw new Error('No transactional email provider is configured (BREVO_API_KEY or RESEND_API_KEY)')
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: config.emailFrom,
      to: [message.to],
      subject: message.subject,
      text: message.text,
      html: message.html,
    }),
    signal,
  })

  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new Error(`Resend rejected email (${response.status}): ${detail.slice(0, 500)}`)
  }
}
