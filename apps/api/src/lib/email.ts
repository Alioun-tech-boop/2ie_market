import { config } from '../config'

interface SendTransactionalEmail {
  to: string
  subject: string
  text: string
  html: string
}

export async function sendTransactionalEmail(message: SendTransactionalEmail): Promise<void> {
  if (!config.resendApiKey) throw new Error('RESEND_API_KEY is not configured')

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
    signal: AbortSignal.timeout(10_000),
  })

  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new Error(`Resend rejected email (${response.status}): ${detail.slice(0, 500)}`)
  }
}
