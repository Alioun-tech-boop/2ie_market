import type {
  DeliveryMode,
  Location,
  Role,
  Site,
  Store,
  User,
  UserStatus,
} from '@prisma/client'

export type AuthUserRecord = User & {
  location: Location | null
  establishment: { id: string; name: string; acronym: string | null; type: string; sector: string } | null
  store: (Store & { location: Location | null; establishment: { id: string; name: string; acronym: string | null } | null }) | null
}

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
  establishment: { id: string; name: string; acronym: string | null; type: string; sector: string } | null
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

/** DTO privé : contient les coordonnées et la localisation du propriétaire uniquement. */
export function toSelfUser(user: AuthUserRecord): SelfUser {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    phone: user.phoneE164,
    role: user.role,
    status: user.status,
    profilePhotoUrl: user.profilePhotoUrl,
    createdAt: user.createdAt.toISOString(),
    isStudent: user.isStudent,
    establishment: user.establishment,
    location: user.location ? {
      site: user.location.site,
      buildingNumber: user.location.buildingNumber,
      roomNumber: user.location.roomNumber,
      floor: user.location.floor,
      reference: user.location.reference,
    } : null,
    store: user.store
      ? {
          id: user.store.id,
          name: user.store.name,
          slug: user.store.slug,
          description: user.store.description,
          logoUrl: user.store.logoUrl,
          coverUrl: user.store.coverUrl,
          deliveryModes: user.store.deliveryModes,
          isActive: user.store.isActive,
          approvalStatus: user.store.approvalStatus,
          reviewNote: user.store.reviewNote,
          reviewedAt: user.store.reviewedAt?.toISOString() ?? null,
          subscriptionExpiresAt: user.store.subscriptionExpiresAt?.toISOString() ?? null,
          createdAt: user.store.createdAt.toISOString(),
          location: user.store.location ? {
            site: user.store.location.site,
            reference: user.store.location.reference,
          } : null,
          establishment: user.store.establishment,
        }
      : null,
  }
}

/** DTO public : aucun email, téléphone ni localisation détaillée (RG-17). */
export function toPublicUser(user: Pick<User, 'id' | 'firstName' | 'lastName' | 'profilePhotoUrl'>) {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    profilePhotoUrl: user.profilePhotoUrl,
  }
}

/** Vue admin : coordonnées utiles à la modération, mais jamais chambre/bâtiment/étage. */
export function toAdminUser(user: AuthUserRecord) {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    phone: user.phoneE164,
    role: user.role,
    status: user.status,
    site: user.location?.site ?? null,
    establishment: user.establishment,
    createdAt: user.createdAt.toISOString(),
  }
}
