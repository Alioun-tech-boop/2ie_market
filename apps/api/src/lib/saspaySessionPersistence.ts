import { HttpError } from './errors'

/**
 * A provider session may already exist even when persisting its identifiers fails.
 * Keep the reservation pending and force reconciliation; never treat this as a
 * definitive payment failure or release reserved inventory.
 */
export async function persistProviderSession<T>(persist: () => Promise<T>): Promise<T> {
  try {
    return await persist()
  } catch {
    throw new HttpError(
      502,
      'SASPAY_SESSION_PERSISTENCE_UNCERTAIN',
      'La session de paiement a été créée, mais son enregistrement a échoué. Ne recommencez pas le paiement ; le statut doit être vérifié.',
    )
  }
}
