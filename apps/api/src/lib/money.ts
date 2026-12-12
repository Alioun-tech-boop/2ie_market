/** Les montants des commandes et billets sont stockés en centimes (RG-05). */
export function formatCentsAsFcfa(amountCents: number): string {
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(amountCents / 100) + ' FCFA'
}

/** Les montants d'abonnement sont stockés directement en FCFA entiers. */
export function formatFcfaAmount(amount: number): string {
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(amount) + ' FCFA'
}

/** SasPay reprend l'unité de stockage du paiement associé. */
export function formatSasPayAmount(amount: number, purpose: string): string {
  const centBasedPurposes = ['STORE_ORDER_GROUP', 'EVENT_STAND_SALE', 'EVENT_TICKET_SALE']
  return centBasedPurposes.includes(purpose) ? formatCentsAsFcfa(amount) : formatFcfaAmount(amount)
}
