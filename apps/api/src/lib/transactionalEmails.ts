import { config } from '../config'
import { sendTransactionalEmail } from './email'
import { formatCentsAsFcfa, formatFcfaAmount, formatSasPayAmount } from './money'

function escapeHtml(value: string): string {
  const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
  return value.replace(/[&<>"']/g, (character) => entities[character] ?? character)
}

function date(value: Date): string {
  return new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'long', timeStyle: 'short', timeZone: 'Africa/Ouagadougou',
  }).format(value)
}

function layout(title: string, body: string, action?: { label: string; url: string }): string {
  const button = action
    ? '<p style="margin:28px 0"><a href="' + escapeHtml(action.url) + '" style="display:inline-block;background:#155eef;color:#fff;text-decoration:none;font-weight:700;padding:13px 20px;border-radius:10px">' + escapeHtml(action.label) + '</a></p>'
    : ''
  return '<div style="font-family:Arial,sans-serif;max-width:600px;margin:24px auto;padding:28px;color:#172033;background:#fff;border:1px solid #e5eaf2;border-radius:16px"><div style="font-size:24px;font-weight:800;letter-spacing:-.5px;color:#155eef;margin-bottom:24px">Studify</div><h1 style="font-size:22px;line-height:1.35">' + escapeHtml(title) + '</h1><div style="font-size:15px;line-height:1.7;color:#334155">' + body + '</div>' + button + '<p style="margin-top:32px;padding-top:16px;border-top:1px solid #e5eaf2;color:#64748b;font-size:12px">Cet e-mail a été envoyé automatiquement par Studify. Pour toute question, contactez le support depuis votre compte.</p></div>'
}

async function deliver(to: string, subject: string, text: string, html: string): Promise<void> {
  await sendTransactionalEmail({ to, subject, text, html })
}

export async function sendWelcomeEmail(input: { to: string; firstName: string; role: string }): Promise<void> {
  const name = escapeHtml(input.firstName)
  const merchant = input.role === 'MERCHANT'
  const text = merchant
    ? 'Bonjour ' + input.firstName + ', votre adresse e-mail est confirmée et votre compte Studify est créé. Votre boutique sera accessible après validation administrative.'
    : 'Bonjour ' + input.firstName + ', votre adresse e-mail est confirmée et votre compte Studify est créé. Bienvenue !'
  const html = layout('Bienvenue sur Studify !', '<p>Bonjour ' + name + ',</p><p>Votre adresse e-mail est confirmée et votre compte Studify est créé.</p>' + (merchant
    ? '<p>Votre demande de création de boutique sera examinée par notre équipe. Vous recevrez une notification dès qu’elle sera traitée.</p>'
    : '<p>Vous pouvez dès maintenant découvrir les annonces et les événements disponibles sur Studify.</p>'), { label: 'Accéder à Studify', url: config.frontendUrl })
  await deliver(input.to, 'Bienvenue sur Studify — votre compte est confirmé', text, html)
}

export async function sendNewOrderEmail(input: {
  to: string; firstName: string; storeName: string; orderNumber: string; totalCents: number;
  clientName: string; items: Array<{ title: string; quantity: number; lineTotalCents: number }>
}): Promise<void> {
  const rows = input.items.map((item) => '<tr><td style="padding:8px;border-bottom:1px solid #e5eaf2">' + escapeHtml(item.title) + '</td><td style="padding:8px;text-align:center;border-bottom:1px solid #e5eaf2">' + item.quantity + '</td><td style="padding:8px;text-align:right;border-bottom:1px solid #e5eaf2">' + formatCentsAsFcfa(item.lineTotalCents) + '</td></tr>').join('')
  const text = 'Bonjour ' + input.firstName + ', nouvelle commande ' + input.orderNumber + ' pour ' + input.storeName + '. Client : ' + input.clientName + '. Total : ' + formatCentsAsFcfa(input.totalCents) + '.'
  const html = layout('Nouvelle commande reçue', '<p>Bonjour ' + escapeHtml(input.firstName) + ',</p><p>Une nouvelle commande vient d’être passée dans votre boutique <strong>' + escapeHtml(input.storeName) + '</strong>.</p><p><strong>Commande :</strong> ' + escapeHtml(input.orderNumber) + '<br><strong>Client :</strong> ' + escapeHtml(input.clientName) + '</p><table style="width:100%;border-collapse:collapse"><thead><tr><th align="left">Article</th><th>Qté</th><th align="right">Montant</th></tr></thead><tbody>' + rows + '</tbody></table><p style="font-size:18px"><strong>Total : ' + formatCentsAsFcfa(input.totalCents) + '</strong></p>', { label: 'Voir mes commandes', url: config.frontendUrl + '/tableau-de-bord?section=orders' })
  await deliver(input.to, 'Nouvelle commande ' + input.orderNumber + ' — Studify', text, html)
}

export async function sendTicketPaymentEmail(input: {
  to: string; firstName: string; eventTitle: string; eventStartsAt: Date; location: string;
  ticketType: string; quantity: number; totalCents: number; bookingReference: string
}): Promise<void> {
  const start = date(input.eventStartsAt)
  const text = 'Bonjour ' + input.firstName + ', votre paiement est confirmé pour ' + input.eventTitle + '. ' + input.quantity + ' billet(s), référence ' + input.bookingReference + '.'
  const html = layout('Paiement de vos billets confirmé', '<p>Bonjour ' + escapeHtml(input.firstName) + ',</p><p>Votre paiement a bien été confirmé. Vos billets sont maintenant disponibles dans votre espace Studify, rubrique <strong>Mes billets</strong>.</p><p><strong>Événement :</strong> ' + escapeHtml(input.eventTitle) + '<br><strong>Date :</strong> ' + escapeHtml(start) + '<br><strong>Lieu :</strong> ' + escapeHtml(input.location) + '<br><strong>Type :</strong> ' + escapeHtml(input.ticketType) + '<br><strong>Quantité :</strong> ' + input.quantity + '<br><strong>Référence :</strong> ' + escapeHtml(input.bookingReference) + '<br><strong>Montant payé :</strong> ' + formatCentsAsFcfa(input.totalCents) + '</p><p>Ouvrez chaque billet dans Studify pour afficher son QR code à présenter à l’entrée.</p>', { label: 'Ouvrir Studify', url: config.frontendUrl })
  await deliver(input.to, 'Paiement confirmé — billets pour ' + input.eventTitle, text, html)
}

export async function sendSubscriptionRenewalEmail(input: {
  to: string; firstName: string; storeName: string; amount: number; durationMonths: number; expiresAt: Date
}): Promise<void> {
  const expiry = date(input.expiresAt)
  const plan = input.durationMonths === 12 ? '12 mois' : input.durationMonths + ' mois'
  const text = 'Bonjour ' + input.firstName + ', votre renouvellement d’abonnement Studify pour ' + input.storeName + ' est confirmé. Montant : ' + formatFcfaAmount(input.amount) + '. Nouvelle expiration : ' + expiry + '.'
  const html = layout('Renouvellement d’abonnement confirmé', '<p>Bonjour ' + escapeHtml(input.firstName) + ',</p><p>Le paiement de votre abonnement vendeur pour <strong>' + escapeHtml(input.storeName) + '</strong> a été confirmé.</p><p><strong>Montant :</strong> ' + formatFcfaAmount(input.amount) + '<br><strong>Durée :</strong> ' + escapeHtml(plan) + '<br><strong>Nouvelle date d’expiration :</strong> ' + escapeHtml(expiry) + '</p>', { label: 'Accéder à ma boutique', url: config.frontendUrl + '/profil' })
  await deliver(input.to, 'Abonnement renouvelé — ' + input.storeName, text, html)
}

export async function sendAccountSuspensionEmail(input: { to: string; firstName: string }): Promise<void> {
  const text = 'Bonjour ' + input.firstName + ', votre compte Studify a été suspendu par l’administration. Vous ne pouvez plus accéder aux fonctionnalités réservées aux comptes actifs. Contactez le support Studify pour obtenir des informations.'
  const html = layout('Votre compte Studify a été suspendu', '<p>Bonjour ' + escapeHtml(input.firstName) + ',</p><p>Nous vous informons que votre compte a été suspendu par l’administration Studify. L’accès aux fonctionnalités réservées aux comptes actifs est temporairement désactivé.</p><p>Si vous souhaitez obtenir des précisions ou contester cette décision, veuillez contacter le support Studify.</p>')
  await deliver(input.to, 'Information importante : suspension de votre compte Studify', text, html)
}

export async function sendListingSuspensionEmail(input: {
  to: string; firstName: string; listingTitle: string; restored?: boolean
}): Promise<void> {
  const subject = input.restored ? 'Votre article est de nouveau visible — Studify' : 'Votre article a été suspendu — Studify'
  const text = input.restored
    ? 'Bonjour ' + input.firstName + ', votre article « ' + input.listingTitle + ' » a été réactivé sur Studify.'
    : 'Bonjour ' + input.firstName + ', votre article « ' + input.listingTitle + ' » a été suspendu et n’est plus visible dans le catalogue Studify. Contactez le support si vous souhaitez obtenir des précisions.'
  const title = input.restored ? 'Votre article a été réactivé' : 'Votre article a été suspendu'
  const html = layout(title, '<p>Bonjour ' + escapeHtml(input.firstName) + ',</p><p>' + (input.restored
    ? 'Votre article <strong>' + escapeHtml(input.listingTitle) + '</strong> est de nouveau publié et visible dans le catalogue.'
    : 'Votre article <strong>' + escapeHtml(input.listingTitle) + '</strong> a été suspendu par l’administration et n’est plus visible dans le catalogue.') + '</p><p>Pour toute précision, contactez le support Studify.</p>', { label: 'Gérer mes annonces', url: config.frontendUrl + '/tableau-de-bord?section=catalogue' })
  await deliver(input.to, subject, text, html)
}


export async function sendSasPayTransactionEmail(input: {
  to: string
  firstName: string
  amount: number
  transactionId: string
  purpose: string
  description: string
  chargedAmount?: number | null
}): Promise<void> {
  const amount = formatSasPayAmount(input.amount, input.purpose)
  const charged = input.chargedAmount != null && input.chargedAmount !== input.amount
    ? '<br><strong>Montant débité par SasPay :</strong> ' + formatSasPayAmount(input.chargedAmount, input.purpose)
    : ''
  const text = 'Bonjour ' + input.firstName + ', votre paiement Studify via SasPay est confirmé. ' + input.description + '. Montant : ' + amount + '. Référence de transaction : ' + input.transactionId + '.'
  const html = layout('Paiement confirmé', '<p>Bonjour ' + escapeHtml(input.firstName) + ',</p><p>Votre transaction a été confirmée avec succès par SasPay.</p><p><strong>Opération :</strong> ' + escapeHtml(input.purpose) + '<br><strong>Détail :</strong> ' + escapeHtml(input.description) + '<br><strong>Montant :</strong> ' + escapeHtml(amount) + charged + '<br><strong>Référence SasPay :</strong> ' + escapeHtml(input.transactionId) + '</p><p>Conservez cet e-mail comme justificatif de paiement.</p>', { label: 'Accéder à Studify', url: config.frontendUrl })
  await deliver(input.to, 'Paiement confirmé via SasPay — Studify', text, html)
}
