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
  establishment: { id: string; name: string; acronym: string | null }
  ticketTypes: EventTicketType[]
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
  book: (eventId: string, ticketTypeId: string, quantity = 1) => api<{ booking: { reference: string; tickets: Array<{ id: string; reference: string; status: string; qrPayload: string }> } }>(`/events/${eventId}/bookings`, { method: 'POST', body: JSON.stringify({ ticketTypeId, quantity }) }),
  representation: () => api<{ establishment: { id: string; name: string } | null }>('/me/event-representation'),
  create: (payload: {
    title: string; description: string; location: string; startsAt: string; endsAt?: string | null
    visibility: 'PUBLIC' | 'ESTABLISHMENT'; status: 'DRAFT' | 'PUBLISHED'
    ticketTypes: { name: string; description?: string | null; priceCents: number; quota: number }[]
  }) => api<{ event: StudifyEvent }>('/events', { method: 'POST', body: JSON.stringify(payload) }),
  myTickets: () => api<{ bookings: Array<{
    id: string; reference: string; paymentStatus: string; event: { id: string; title: string; startsAt: string; location: string; status: string }
    ticketType: { name: string; priceCents: number }; tickets: EventTicket[]
  }> }>('/me/event-tickets'),
  scan: (token: string) => api<{ valid: boolean; result: string; message: string; ticket?: {
    reference: string; status: string; event: { title: string }; category: string; attendee: string
  } }>('/events/tickets/scan', { method: 'POST', body: JSON.stringify({ token }) }),
}
