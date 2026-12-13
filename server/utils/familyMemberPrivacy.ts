import type { privacySettings } from '../database/schema'

type MemberPrivacy = Pick<typeof privacySettings.$inferSelect,
  'showLivingPeople' | 'showBirthDate' | 'showDeathDate' | 'showContact'>

type MemberFields = {
  isAlive: boolean
  birthDate: Date | null
  birthPlace: string | null
  deathDate: Date | null
  deathPlace: string | null
  address: string | null
  phone?: string | null
  email?: string | null
  notesPrivate?: string | null
}

export function visibleFamilyMember<T extends MemberFields>(member: T, privacy?: MemberPrivacy) {
  if (member.isAlive && !privacy?.showLivingPeople) return null
  const masked = { ...member }
  if (!privacy?.showBirthDate) {
    masked.birthDate = null
    masked.birthPlace = null
  }
  if (privacy?.showDeathDate === false) {
    masked.deathDate = null
    masked.deathPlace = null
  }
  if (!privacy?.showContact) {
    masked.address = null
    if ('email' in masked) masked.email = null
    if ('phone' in masked) masked.phone = null
  }
  if ('notesPrivate' in masked) masked.notesPrivate = null
  return masked
}
