import type { Site } from '@2ie/shared'

export type Role = 'CLIENT' | 'MERCHANT' | 'ADMIN'
export type UserStatus = 'ACTIVE' | 'SUSPENDED'
export type DeliveryMode = 'HAND_DELIVERY' | 'MEETUP_POINT' | 'COURIER_DELIVERY'

export interface SelfUser {
  id: string
  firstName: string
  lastName: string
  email: string
  phone: string
  role: Role
  status: UserStatus
  profilePhotoUrl: string | null
  createdAt: string
  isStudent: boolean
  establishment: { id: string; name: string; acronym: string | null; type: string; sector: string; city: string | null } | null
  location: {
    site: Site
    buildingNumber: string
    roomNumber: string
    floor: number
    reference: string
  } | null
  store: {
    id: string
    name: string
    slug: string
    description: string
    logoUrl: string | null
    coverUrl: string | null
    deliveryModes: DeliveryMode[]
    isActive: boolean
    approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED'
    reviewNote: string | null
    reviewedAt: string | null
    subscriptionExpiresAt: string | null
    createdAt: string
    location: { site: Site; reference: string } | null
    establishment: { id: string; name: string; acronym: string | null } | null
  } | null
}

export interface FieldIssues {
  fieldErrors: Record<string, string[]>
  formErrors: string[]
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly issues?: FieldIssues,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

const configuredApiUrl = import.meta.env.VITE_API_URL
// En production, always use the same-origin Netlify proxy. This keeps auth
// cookies first-party and avoids browsers blocking cross-site refresh cookies.
export const API_URL = import.meta.env.PROD
  ? '/api'
  : String(configuredApiUrl || 'http://localhost:3000').replace(/\/+$/, '')

/** Résout les URL d'images historiques (/uploads) et les URL publiques Supabase. */
export function assetUrl(path: string | null | undefined): string | null {
  const value = path?.trim()
  if (!value) return null
  if (/^(https?:)?\/\//i.test(value) || /^(data:|blob:)/i.test(value)) return value
  // Ne jamais laisser une configuration Vite absente faire planter tout le rendu React.
  const base = String(API_URL || (import.meta.env.PROD ? '/api' : 'http://localhost:3000')).replace(/\/+$/, '')
  const normalizedPath = value.startsWith('/') ? value : `/${value}`
  if (base.endsWith('/api') && normalizedPath.startsWith('/api/')) {
    return `${base}${normalizedPath.slice(4)}`
  }
  return `${base}${normalizedPath}`
}

let refreshInFlight: Promise<boolean> | null = null

async function refreshSessionOnce(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = fetch(`${API_URL}/v1/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    }).then((response) => response.ok).catch(() => false)
      .finally(() => { refreshInFlight = null })
  }
  return refreshInFlight
}

function publicErrorMessage(code: string, status: number): string {
  const messages: Record<string, string> = {
    INVALID_CREDENTIALS: 'Adresse e-mail ou mot de passe incorrect.',
    EMAIL_NOT_VERIFIED: 'Confirmez votre adresse e-mail avec le code reçu avant de vous connecter.',
    INVALID_VERIFICATION_CODE: 'Le code doit contenir 6 chiffres.',
    VERIFICATION_CODE_INVALID: 'Code invalide ou expiré. Vérifiez le code ou demandez-en un nouveau.',
    EMAIL_ALREADY_VERIFIED: 'Cette adresse e-mail est déjà vérifiée.',
    INVALID_RESET_CODE: 'Le code doit contenir 6 chiffres.',
    RESET_CODE_INVALID: 'Code invalide ou expiré. Vérifiez le code ou demandez-en un nouveau.',
    WEAK_PASSWORD: 'Le mot de passe doit contenir 8 caractères, une majuscule, une minuscule et un chiffre.',
    UNAUTHENTICATED: 'Votre session a expiré. Connectez-vous à nouveau.',
    INVALID_SESSION: 'Votre session a expiré. Connectez-vous à nouveau.',
    INVALID_REFRESH_TOKEN: 'Votre session a expiré. Connectez-vous à nouveau.',
    ACCOUNT_SUSPENDED: 'Ce compte est temporairement indisponible.',
    CLIENT_SPACE_REQUIRED: 'Passez à votre espace client pour effectuer un achat ou consulter vos commandes personnelles.',
    MERCHANT_PENDING: 'Votre demande vendeur est encore en attente de validation.',
    MERCHANT_REJECTED: 'Votre demande vendeur a été refusée. Contactez l’administration.',
    MERCHANT_NOT_APPROVED: 'Cette fonction sera accessible après validation de votre compte vendeur.',
    SUBSCRIPTION_EXPIRED: 'Votre abonnement vendeur est expiré. Renouvelez-le pour réactiver votre boutique.',
    STORAGE_SIGN_FAILED: 'Le justificatif de paiement est temporairement inaccessible. Réessayez.',
    ORIGIN_FORBIDDEN: 'Cette action n’a pas pu être effectuée. Actualisez la page puis réessayez.',
    LISTING_NOT_FOUND: 'Cette annonce n’est plus disponible.',
    CONFLICT: 'Cette opération ne peut pas être effectuée avec ces informations.',
    FILE_TOO_LARGE: 'Le fichier est trop volumineux. Choisissez une image de moins de 2 Mo.',
    INVALID_IMAGE: 'Le fichier image ne peut pas être utilisé. Essayez un autre format.',
    STORAGE_NOT_CONFIGURED: 'Le stockage des images doit être configuré par l’administrateur.',
    STORAGE_UNAVAILABLE: 'Le stockage des images est temporairement indisponible. Réessayez.',
    STORAGE_UPLOAD_FAILED: 'L’image n’a pas pu être enregistrée. Réessayez dans quelques instants.',
    VALIDATION_ERROR: 'Certaines informations sont manquantes ou incorrectes. Vérifiez les champs signalés puis réessayez.',
    EMAIL_EXISTS: 'Un compte utilise déjà cette adresse e-mail. Connectez-vous ou utilisez une autre adresse.',
    INVALID_EMAIL: 'Saisissez une adresse e-mail valide, par exemple nom@exemple.com.',
    ESTABLISHMENT_INVALID: 'L’établissement sélectionné n’est plus disponible. Actualisez la liste puis choisissez-en un autre.',
    NO_REFRESH_TOKEN: 'Votre session n’est plus active. Connectez-vous à nouveau.',
    LOCATION_NOT_APPLICABLE: 'Les informations de résidence sont réservées aux étudiants de 2iE. Modifiez votre établissement ou retirez ces informations.',
    STORE_NOT_FOUND: 'Cette boutique n’existe plus ou n’est pas accessible.',
    STORE_REQUIRED: 'Ce compte ne possède pas encore de boutique. Créez d’abord une boutique avant de lui attribuer le rôle commerçant.',
    LISTING_UNAVAILABLE: 'Cette annonce n’est plus disponible. Elle a peut-être été retirée ou son stock est épuisé.',
    OUT_OF_STOCK: 'Cette annonce est actuellement en rupture de stock. Choisissez un autre article ou réessayez plus tard.',
    OWN_LISTING: 'Vous ne pouvez pas acheter votre propre annonce. Utilisez un autre compte pour passer commande.',
    CART_ITEM_NOT_FOUND: 'Cet article n’est plus dans votre panier. Actualisez votre panier avant de continuer.',
    EMPTY_CART: 'Votre panier est vide. Ajoutez au moins un article avant de passer commande.',
    DELIVERY_LOCATION_REQUIRED: 'Précisez le lieu où vous souhaitez recevoir votre commande avant de continuer.',
    MEETING_POINT_INVALID: 'Le point de rendez-vous choisi n’est plus disponible. Sélectionnez un autre lieu.',
    PHONE_INVALID: 'Le numéro de téléphone indiqué est incomplet ou incorrect. Vérifiez-le puis réessayez.',
    CART_CHANGED: 'La disponibilité ou la quantité d’un article a changé. Actualisez votre panier et vérifiez les quantités.',
    ORDER_NOT_FOUND: 'Cette commande est introuvable ou n’est plus accessible depuis votre compte.',
    ORDER_CHANGED: 'Cette commande vient d’être modifiée. Actualisez la page pour afficher son état actuel.',
    ORDER_NOT_CONFIRMED: 'Cette commande doit d’abord être confirmée par le vendeur avant de choisir un livreur.',
    DELIVERY_NOT_APPLICABLE: 'Cette commande ne prévoit pas de livraison à domicile. Consultez les modalités de retrait indiquées.',
    COURIER_UNAVAILABLE: 'Aucun livreur sélectionné ne peut effectuer cette livraison actuellement. Choisissez un autre livreur ou contactez le vendeur.',
    INVALID_STATUS: 'Cette action n’est pas possible dans l’état actuel de la commande. Actualisez la page.',
    EVENT_NOT_FOUND: 'Cet événement est introuvable, a été annulé ou n’est pas accessible avec votre compte.',
    EVENT_REPRESENTATIVE_REQUIRED: 'Seul le représentant désigné de votre établissement peut effectuer cette opération.',
    EVENT_POSTER_REQUIRED: 'Ajoutez une affiche à l’événement avant de continuer.',
    INVALID_EVENT_DATES: 'La date et l’heure de fin doivent être postérieures à celles du début.',
    EVENT_CREATION_FEE_NOT_REQUIRED: 'Les frais de création sont déjà réglés ou cet événement est déjà publié. Aucun nouveau paiement n’est nécessaire.',
    EVENT_CREATION_PAYMENT_PENDING: 'Un paiement des frais de création est déjà en cours. Vérifiez son statut avant de recommencer pour éviter un double paiement.',
    TICKET_LOT_CHECKOUT_UNCERTAIN: 'Le paiement des lots est déjà en cours ou sa confirmation est en attente. Consultez vos achats avant de relancer le paiement.',
    TICKET_LOT_STATE_CHANGED: 'Le statut de votre achat de lots vient de changer. Actualisez la page avant de continuer.',
    EVENT_STAND_NOT_FOUND: 'Cette offre de stand n’est plus disponible. Actualisez la page pour voir les offres restantes.',
    EVENT_ALREADY_STARTED: 'La vente ou la réservation est terminée, car l’événement a déjà commencé.',
    EVENT_STAND_QUOTA_EXCEEDED: 'Il ne reste pas assez de stands disponibles pour cette réservation. Réduisez la quantité ou choisissez une autre offre.',
    TICKET_TYPE_NOT_FOUND: 'Cette catégorie de billet n’est plus disponible. Actualisez la page et choisissez une autre catégorie.',
    TICKET_QUOTA_EXCEEDED: 'Le nombre de billets disponibles est insuffisant. Réduisez la quantité ou choisissez une autre catégorie.',
    TICKET_PAYMENT_PENDING: 'Un paiement de billets est déjà en cours. Vérifiez vos billets et vos paiements avant de recommencer.',
    TICKET_STOCK_INSUFFICIENT: 'Le stock de billets de cet événement est insuffisant. Le représentant doit approvisionner les billets avant la vente.',
    TICKET_STOCK_CHANGED: 'Le stock de billets vient de changer. Actualisez la page puis réessayez avec la quantité disponible.',
    TICKET_LOT_PAYMENT_REQUIRED: 'Le représentant doit d’abord acheter des lots de billets pour permettre cette opération.',
    SCANNER_ACCESS_INVALID: 'Le lien du scanner ou son mot de passe est incorrect, expiré ou désactivé. Demandez un nouvel accès au représentant.',
    TICKET_SCAN_FORBIDDEN: 'Votre compte n’est pas autorisé à contrôler les billets de cet établissement.',
    ESTABLISHMENT_NOT_FOUND: 'Cet établissement est introuvable ou n’est plus disponible.',
    REPRESENTATIVE_MUST_BELONG_TO_SCHOOL: 'Le représentant choisi doit être un utilisateur actif de l’établissement concerné.',
    SUBSCRIPTION_CHECKOUT_UNCERTAIN: 'Une demande de paiement d’abonnement est déjà en cours ou attend une confirmation. Consultez votre abonnement avant de recommencer.',
    SUBSCRIPTION_CHECKOUT_RACE: 'La session de paiement vient d’être créée. Actualisez la page pour poursuivre le paiement existant.',
    SUBSCRIPTION_PAYMENT_NOT_FOUND: 'Ce renouvellement d’abonnement est introuvable ou n’est plus accessible.',
    SUBSCRIPTION_PAYMENT_REVIEWED: 'Ce renouvellement a déjà été traité. Actualisez la page pour voir son statut.',
    MERCHANT_APPLICATION_NOT_FOUND: 'Cette demande de compte vendeur est introuvable ou a déjà été supprimée.',
    MERCHANT_ALREADY_APPROVED: 'Cette boutique est déjà validée. Vous n’avez aucune autre action à effectuer.',
    MERCHANT_APPLICATION_REVIEWED: 'Cette demande vendeur a déjà été examinée. Actualisez la page pour voir la décision.',
    ADMIN_MERCHANT_CONFLICT: 'Un compte administrateur ne peut pas être transformé en compte vendeur.',
    USER_NOT_FOUND: 'Cet utilisateur est introuvable ou n’est plus disponible.',
    SELF_DELETE: 'Vous ne pouvez pas supprimer le compte administrateur avec lequel vous êtes connecté.',
    ADMIN_DELETE_PROTECTED: 'La suppression d’un compte administrateur n’est pas autorisée depuis cette interface.',
    SELF_SUSPENSION: 'Vous ne pouvez pas suspendre ou réactiver votre propre compte.',
    ADMIN_STATUS_PROTECTED: 'Le statut d’un compte administrateur ne peut pas être modifié depuis cette interface.',
    SELF_ROLE_CHANGE: 'Vous ne pouvez pas modifier votre propre rôle.',
    ADMIN_ROLE_PROTECTED: 'Le rôle d’un compte administrateur ne peut pas être modifié depuis cette interface.',
    ROLE_UNCHANGED: 'Cet utilisateur possède déjà ce rôle. Aucun changement n’a été effectué.',
    USER_ROLE_CHANGED: 'Le rôle de cet utilisateur vient d’être modifié. Actualisez la page avant de réessayer.',
    REPORT_NOT_FOUND: 'Ce signalement est introuvable ou a déjà été traité.',
    CATEGORY_NOT_FOUND: 'Cette catégorie est introuvable ou a été supprimée.',
    INVALID_PARENT: 'Cette catégorie ne peut pas être son propre parent. Choisissez une autre catégorie.',
    SECURITY_EVENT_NOT_FOUND: 'Cet événement de sécurité est introuvable ou a déjà été supprimé.',
    COURIER_HOURS_INVALID: 'L’heure de fin de disponibilité doit être postérieure à l’heure de début.',
    COURIER_NOT_FOUND: 'Ce livreur est introuvable ou n’est plus disponible.',
    REVIEWS_DISABLED: 'La publication des avis est temporairement désactivée. Réessayez plus tard.',
    OWN_LISTING_REVIEW: 'Vous ne pouvez pas noter votre propre annonce. Seuls les acheteurs peuvent laisser un avis.',
    OWN_STORE_REVIEW: 'Vous ne pouvez pas publier un avis sur votre propre boutique.',
    PURCHASE_REQUIRED: 'Vous pourrez publier un avis après avoir effectué une commande terminée auprès de cette boutique.',
    OWN_LISTING_REPORT: 'Vous ne pouvez pas signaler votre propre annonce.',
    REPORT_ALREADY_OPEN: 'Un signalement concernant cette annonce est déjà en cours de traitement.',
    TOO_MANY_PHOTOS: 'Vous avez atteint la limite de 6 photos pour cette annonce. Retirez une photo avant d’en ajouter une autre.',
    ESTABLISHMENT_VISIBILITY_UNAVAILABLE: 'La visibilité limitée à un établissement est réservée aux comptes étudiants. Choisissez la visibilité « Tout Studify ».',
    INVALID_PROMOTION_PRICE: 'L’ancien prix doit être strictement supérieur au prix promotionnel.',
    PHOTO_NOT_FOUND: 'Cette photo est introuvable ou a déjà été supprimée.',
    NOTIFICATION_NOT_FOUND: 'Cette notification est introuvable ou a déjà été supprimée.',
    TOO_MANY_NOTIFICATION_STREAMS: 'Trop de connexions de notifications sont ouvertes sur cet appareil. Fermez les autres onglets Studify puis réessayez.',
    PUSH_NOT_CONFIGURED: 'Les notifications sur cet appareil ne sont pas encore configurées. Réessayez plus tard ou contactez l’assistance Studify.',
    CRON_UNAUTHORIZED: 'Cette opération est réservée au service de maintenance Studify.',
    FILE_REQUIRED: 'Sélectionnez un fichier avant de continuer.',
    MISSING_FILE: 'Aucun fichier n’a été sélectionné. Choisissez une image puis réessayez.',
    INVALID_PHOTO_KIND: 'Le type d’image demandé n’est pas reconnu. Actualisez la page puis réessayez.',
    INVALID_PATH: 'L’adresse de cette page ou de cette ressource est incorrecte. Vérifiez le lien utilisé.',
    NOT_FOUND: 'La page ou la ressource demandée n’existe plus. Vérifiez le lien ou revenez à l’accueil.',
    BAD_REQUEST: 'La demande contient des informations manquantes ou incorrectes. Vérifiez les champs puis réessayez.',
    INTERNAL_ERROR: 'Studify rencontre un problème technique. Vos informations n’ont pas pu être traitées. Réessayez dans quelques instants.',
    ORDER_READ_FAILED: 'Votre commande a peut-être été enregistrée, mais son récapitulatif n’a pas pu être chargé. Consultez « Mes commandes » avant de recommencer afin d’éviter une commande en double.',
  }
  if (messages[code]) return messages[code]
  if (status === 401) return 'Votre session a expiré. Connectez-vous à nouveau.'
  if (status === 403) return 'Vous n’êtes pas autorisé à effectuer cette action.'
  if (status === 404) return 'Le contenu demandé est introuvable.'
  if (status === 409) return 'Cette opération ne peut pas être terminée, car les données ont changé. Actualisez la page puis réessayez.'
  if (status === 413) return 'Le fichier envoyé est trop volumineux. Choisissez un fichier plus léger puis réessayez.'
  if (status === 422) return 'Certaines informations ne respectent pas les règles demandées. Vérifiez les champs puis réessayez.'
  if (status === 429) return 'Vous avez effectué trop de tentatives en peu de temps. Patientez quelques instants avant de réessayer.'
  if (status >= 500) return 'Le service rencontre un problème. Réessayez dans quelques instants.'
  return 'Une erreur est survenue. Vérifiez les informations puis réessayez.'
}

/** Convertit toute erreur technique en explication compréhensible pour l'utilisateur. */
export function userErrorMessage(error: unknown, fallback = 'Une erreur est survenue. Réessayez dans quelques instants.'): string {
  if (error instanceof ApiError) return error.message
  if (typeof DOMException !== 'undefined' && error instanceof DOMException) {
    if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
      return 'L’autorisation nécessaire a été refusée. Modifiez les autorisations de votre navigateur puis réessayez.'
    }
    if (error.name === 'AbortError') return 'L’opération a été interrompue. Relancez-la lorsque vous êtes prêt.'
  }
  if (error instanceof TypeError) {
    return 'La connexion au service Studify a échoué. Vérifiez votre connexion Internet puis réessayez.'
  }
  return fallback
}

function sanitizeFieldIssues(value: unknown): FieldIssues | undefined {
  if (!value || typeof value !== 'object') return undefined
  const source = value as { fieldErrors?: Record<string, unknown>; formErrors?: unknown }
  const explain = (message: string) => {
    const normalized = message.toLowerCase()
    if (/required|expected .* received undefined|expected string/.test(normalized)) return 'Ce champ est obligatoire.'
    if (/email/.test(normalized)) return 'Saisissez une adresse e-mail valide.'
    if (/too small|at least|minimum/.test(normalized)) return 'Cette valeur est trop courte ou trop petite.'
    if (/too big|at most|maximum/.test(normalized)) return 'Cette valeur dépasse la limite autorisée.'
    if (/invalid enum|invalid option|expected .* received/.test(normalized)) return 'Choisissez une option parmi celles proposées.'
    if (/url/.test(normalized)) return 'Saisissez une adresse web valide.'
    return 'Vérifiez cette information puis réessayez.'
  }
  const fieldErrors: Record<string, string[]> = {}
  for (const [field, messages] of Object.entries(source.fieldErrors ?? {})) {
    if (Array.isArray(messages)) fieldErrors[field] = messages.map((message) => explain(String(message)))
  }
  const formErrors = Array.isArray(source.formErrors)
    ? source.formErrors.map((message) => explain(String(message)))
    : []
  return { fieldErrors, formErrors }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const isFormData = options.body instanceof FormData
  // Ne pas annoncer application/json pour les POST/DELETE sans corps :
  // Fastify rejette un JSON vide avant même d'atteindre la route (favoris,
  // suppression d'annonce, déconnexion, etc.).
  const headers = new Headers(options.headers)
  headers.set('Accept', 'application/json')
  if (typeof window !== 'undefined') {
    headers.set('X-Studify-Space', window.localStorage.getItem('studify-active-space') ?? 'CLIENT')
  }
  if (!isFormData && options.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const request = () => fetch(`${API_URL}/v1${path}`, {
    ...options,
    credentials: 'include',
    headers,
  })

  let response = await request()
  const canRefresh = response.status === 401 &&
    !['/auth/refresh', '/auth/session', '/auth/login', '/auth/register', '/auth/logout'].includes(path)
  if (canRefresh && await refreshSessionOnce()) response = await request()

  const data: Record<string, unknown> = await response.json().catch(() => ({}))
  if (!response.ok) {
    const code = typeof data.error === 'string' ? data.error : 'UNKNOWN_ERROR'
    throw new ApiError(response.status, code, publicErrorMessage(code, response.status), sanitizeFieldIssues(data.issues))
  }
  return data as T
}

export interface RegisterPayload {
  role: 'CLIENT' | 'MERCHANT'
  firstName: string
  lastName: string
  email: string
  password: string
  phone: string
  isStudent: boolean
  establishmentId: string | null
  site?: Site
  buildingNumber?: string
  roomNumber?: string
  floor?: number
  storeName?: string
  description?: string
  acceptPrivacy: boolean
  acceptTerms: boolean
  acceptManagement: boolean
}

export interface LoginPayload {
  email: string
  password: string
}

type UserResponse = { user: SelfUser }

export const authApi = {
  session: () => api<{ user: SelfUser | null }>('/auth/session'),
  me: () => api<UserResponse>('/auth/me'),
  refresh: () => api<UserResponse>('/auth/refresh', { method: 'POST' }),
  login: (payload: LoginPayload) =>
    api<UserResponse>('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  register: (payload: RegisterPayload) =>
    api<{ ok: boolean; email: string; verificationEmailPending?: boolean }>('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  verifyEmail: (payload: { email: string; code: string }) => api<UserResponse>('/auth/email/verify', { method: 'POST', body: JSON.stringify(payload) }),
  resendEmailVerification: (email: string) => api<{ ok: boolean; message: string }>('/auth/email/resend', { method: 'POST', body: JSON.stringify({ email }) }),
  logout: () => api<{ ok: boolean }>('/auth/logout', { method: 'POST' }),
  requestPasswordReset: (email: string) => api<{ ok: boolean; message: string }>('/auth/password/forgot', { method: 'POST', body: JSON.stringify({ email }) }),
  resetPassword: (payload: { email: string; code: string; newPassword: string }) => api<{ ok: boolean; message: string }>('/auth/password/reset', { method: 'POST', body: JSON.stringify(payload) }),
  updateProfile: (payload: {
    firstName?: string
    lastName?: string
    phone?: string
    profilePhotoUrl?: string | null
  }) => api<UserResponse>('/me', { method: 'PATCH', body: JSON.stringify(payload) }),
  updateLocation: (payload: {
    site: Site
    buildingNumber: string
    roomNumber: string
    floor: number
  }) => api<UserResponse>('/me/location', { method: 'PATCH', body: JSON.stringify(payload) }),
  updateStore: (payload: {
    name?: string
    description?: string
    logoUrl?: string | null
    deliveryModes?: DeliveryMode[]
  }) => api<UserResponse>('/me/store', { method: 'PATCH', body: JSON.stringify(payload) }),
  uploadPhoto: (file: File, kind: 'profile' | 'logo' | 'cover') => {
    const form = new FormData()
    form.append('file', file)
    form.append('kind', kind)
    return api<UserResponse>('/me/photo', { method: 'POST', body: form })
  },
  adminUsers: () => api<{ users: AdminUser[] }>('/admin/users'),
  setUserStatus: (id: string, status: 'ACTIVE' | 'SUSPENDED') =>
    api<{ user: { id: string; status: UserStatus } }>(`/admin/users/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
}

export interface AdminUser {
  id: string
  firstName: string
  lastName: string
  email: string
  phone: string
  role: Role
  status: UserStatus
  site: Site
  createdAt: string
}
