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
    VALIDATION_ERROR: 'Certaines informations sont incorrectes. Vérifiez les champs indiqués.',
  }
  if (messages[code]) return messages[code]
  if (status === 401) return 'Votre session a expiré. Connectez-vous à nouveau.'
  if (status === 403) return 'Vous n’êtes pas autorisé à effectuer cette action.'
  if (status === 404) return 'Le contenu demandé est introuvable.'
  if (status === 409) return 'Cette opération est momentanément impossible.'
  if (status >= 500) return 'Le service rencontre un problème. Réessayez dans quelques instants.'
  return 'Une erreur est survenue. Vérifiez les informations puis réessayez.'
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
    throw new ApiError(response.status, code, publicErrorMessage(code, response.status), data.issues as FieldIssues | undefined)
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
