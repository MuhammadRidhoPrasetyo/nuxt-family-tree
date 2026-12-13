export function isFamilyShareActive(link: { expiresAt: Date | null, revokedAt: Date | null }, now = Date.now()) {
  return !link.revokedAt && (!link.expiresAt || link.expiresAt.getTime() > now)
}

// Explicit allowlist prevents internal member fields from reaching public responses.
export function publicFamilyMember(member: {
  id: string, fullName: string, nickname: string | null, gender: string, isAlive: boolean,
  photoUrl: string | null, birthDate: Date | null, deathDate: Date | null,
  positionX: number | null, positionY: number | null
}, privacy?: { showLivingPeople: boolean, showBirthDate: boolean, showDeathDate: boolean }) {
  if (member.isAlive && !privacy?.showLivingPeople) return null
  return {
    id: member.id, fullName: member.fullName, nickname: member.nickname,
    gender: member.gender, isAlive: member.isAlive, photoUrl: member.photoUrl,
    birthDate: privacy?.showBirthDate ? member.birthDate : null,
    deathDate: privacy?.showDeathDate ? member.deathDate : null,
    positionX: member.positionX, positionY: member.positionY
  }
}
