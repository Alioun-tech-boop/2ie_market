export type EventRepresentative = { id: string | null } | null
export type ManagedEvent = { establishmentId: string | null; createdById: string }

/**
 * An establishment representative manages events for their establishment.
 * An independent representative may manage only events they personally created.
 */
export function canManageEvent(
  userId: string,
  representative: EventRepresentative,
  event: ManagedEvent,
): boolean {
  if (!representative) return false
  if (event.establishmentId) return representative.id === event.establishmentId
  return representative.id === null && event.createdById === userId
}
