import { api } from './auth'

export interface EventTicketType {
  id: string
  name: string
  description: string | null
  priceCents: number
  quota: number
  soldCount: number
}
export interface StudifyEvent {
  id: string
  title: string
  description: string
  location: string
  coverUrl: string | null
  startsAt: string
  endsAt: string | null
  visibility: 'PUBLIC' | 'ESTABLISHMENT'
  status: 'DRAFT' | 'PUBLISHED' | 'CANCELLED'
  creationFeeStatus?: 'UNPAID' | 'INITIATING' | 'PENDING' | 'PAID' | 'FAILED'
  establishment: { id: string; name: string; acronym: string | null } | null
  ticketTypes: EventTicketType[]
  standOffers: Array<{ id: string; name: string; description: string | null; priceCents: number; quota: number; soldCount: number }>
}
export interface EventTicket {
  id: string
  reference: string
  status: 'VALID' | 'CANCELLED' | 'REFUNDED'
  issuedAt: string
  qrPayload: string
}
export const eventsApi = {
  list: () => api<{ events: StudifyEvent[] }>('/events'),
  get: (id: string) => api<{ event: StudifyEvent }>(`/events/${id}`),
  book: (eventId: string, ticketTypeId: string, quantity = 1) => api<{ booking: { reference: string; paymentStatus: string; quantity: number; tickets: Array<{ id: string; reference: string; status: string; qrPayload: string }> }; checkoutUrl?: string }>(`/events/${eventId}/bookings`, { method: 'POST', body: JSON.stringify({ ticketTypeId, quantity }) }),
  ticketStock: (eventId: string) => api<{ pricePerLot: number; ticketsPerLot: number; totals: { purchased: number; available: number; sold: number }; lots: Array<{ id: string; lotCount: number; totalTickets: number; remainingTickets: number; soldTickets: number; purchaseAmount: number; status: string; createdAt: string }> }>(`/events/${eventId}/ticket-stock`),
  purchaseStand: (eventId: string, offerId: string, quantity = 1) => api<{ booking: { reference: string; quantity: number; totalCents: number }; checkoutUrl: string }>(`/events/${eventId}/stands/${offerId}/checkout`, { method: 'POST', body: JSON.stringify({ quantity }) }),
  purchaseLots: (eventId: string, lotCount: number) => api<{ checkoutUrl: string; lot: { id: string; lotCount: number; totalTickets: number; purchaseAmount: number } }>(`/events/${eventId}/ticket-lots/checkout`, { method: 'POST', body: JSON.stringify({ lotCount }) }),
  representation: () => api<{ establishment: { id: string | null; name: string } | null }>('/me/event-representation'),
  uploadPoster: (file: File) => { const form = new FormData(); form.append('poster', file); return api<{ coverUrl: string }>('/events/poster', { method: 'POST', body: form }) },
  retryCreationFee: (eventId: string) => api<{ checkoutUrl: string; creationFee: number }>(`/events/${eventId}/creation-fee/checkout`, { method: 'POST', body: JSON.stringify({}) }),
  create: (payload: {
    title: string; description: string; location: string; startsAt: string; endsAt?: string | null
    visibility: 'PUBLIC' | 'ESTABLISHMENT'; status: 'DRAFT' | 'PUBLISHED'
    coverUrl: string
    payoutProvider: 'ORANGE_MONEY' | 'MOOV_MONEY'
    payoutPhone: string
    ticketTypes: { name: string; description?: string | null; priceCents: number; quota: number }[]
    standOffers?: { name: string; description?: string | null; priceCents: number; quota: number }[]
  }) => api<{ event: StudifyEvent; checkoutUrl: string; creationFee: number }>('/events', { method: 'POST', body: JSON.stringify(payload) }),
  myStandBookings: () => api<{ bookings: Array<{
    id: string; reference: string; quantity: number; totalCents: number; paymentStatus: string; createdAt: string
    event: { id: string; title: string; coverUrl: string | null; startsAt: string; location: string; establishment: { name: string; acronym: string | null } | null }
    standOffer: { name: string; description: string | null; priceCents: number }
  }> }>('/me/event-stands'),
  myTickets: () => api<{ bookings: Array<{
    id: string; reference: string; paymentStatus: string; quantity: number; totalCents: number; event: { id: string; title: string; description: string; coverUrl: string | null; startsAt: string; endsAt: string | null; location: string; status: string; establishment: { name: string; acronym: string | null } | null }
    ticketType: { name: string; priceCents: number }; tickets: EventTicket[]
  }> }>('/me/event-tickets'),
  scannerAccess: (eventId: string) => api<{ eligible: boolean; active: boolean; expiresAt: string | null }>(`/events/${eventId}/scanner-access`),
  createScannerAccess: (eventId: string) => api<{ url: string; password: string; expiresAt: string; eventTitle: string }>(`/events/${eventId}/scanner-access/regenerate`, { method: 'POST', body: JSON.stringify({}) }),
  revokeScannerAccess: (eventId: string) => api<{ ok: boolean }>(`/events/${eventId}/scanner-access`, { method: 'DELETE' }),
  scanShared: (accessToken: string, token: string, password: string, scannerLabel: string) => api<{ valid: boolean; result: string; message: string; ticket?: { reference: string; status: string; quantity?: number; event: { title: string }; category: string; attendee: string } }>(`/events/scanner/${accessToken}/scan`, { method: 'POST', body: JSON.stringify({ token, password, scannerLabel: scannerLabel.trim() || 'Collaborateur' }) }),
  scan: (token: string) => api<{ valid: boolean; result: string; message: string; ticket?: {
    reference: string; status: string; quantity?: number; event: { title: string }; category: string; attendee: string
  } }>('/events/tickets/scan', { method: 'POST', body: JSON.stringify({ token }) }),
}
