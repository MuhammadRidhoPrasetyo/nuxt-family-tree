import { and, asc, eq, isNotNull, isNull, or, sql } from 'drizzle-orm'
import { families, familyMembers, familyUserRoles, privacySettings } from '../../database/schema'
import { db } from '../../utils/db'
import { requireCurrentUser } from '../../utils/session'

export default defineEventHandler(async (event) => {
  setHeader(event, 'cache-control', 'private, no-store')
  const user = await requireCurrentUser(event)
  const canSeeLiving = sql`${families.ownerUserId} = ${user.id} OR ${familyUserRoles.role} IS DISTINCT FROM 'VIEWER' OR ${privacySettings.showLivingPeople} IS TRUE`
  const canSeeBirth = sql`${families.ownerUserId} = ${user.id} OR ${familyUserRoles.role} IS DISTINCT FROM 'VIEWER' OR ${privacySettings.showBirthDate} IS TRUE`
  const canSeeDeath = sql`${families.ownerUserId} = ${user.id} OR ${familyUserRoles.role} IS DISTINCT FROM 'VIEWER' OR ${privacySettings.showDeathDate} IS NOT FALSE`
  const canSeeContact = sql`${families.ownerUserId} = ${user.id} OR ${familyUserRoles.role} IS DISTINCT FROM 'VIEWER' OR ${privacySettings.showContact} IS TRUE`

  const members = await db
    .select({
      id: familyMembers.id,
      familyId: families.id,
      familyName: families.name,
      fullName: familyMembers.fullName,
      nickname: familyMembers.nickname,
      gender: familyMembers.gender,
      isAlive: familyMembers.isAlive,
      photoUrl: familyMembers.photoUrl,
      birthPlace: sql<string | null>`CASE WHEN ${canSeeBirth} THEN ${familyMembers.birthPlace} END`,
      birthDate: sql<string | null>`CASE WHEN ${canSeeBirth} THEN ${familyMembers.birthDate}::text END`,
      deathPlace: sql<string | null>`CASE WHEN (${canSeeDeath}) AND ${familyMembers.isAlive} IS FALSE THEN ${familyMembers.deathPlace} END`,
      deathDate: sql<string | null>`CASE WHEN (${canSeeDeath}) AND ${familyMembers.isAlive} IS FALSE THEN ${familyMembers.deathDate}::text END`,
      occupation: familyMembers.occupation,
      education: familyMembers.education,
      address: sql<string | null>`CASE WHEN ${canSeeContact} THEN ${familyMembers.address} END`
    })
    .from(familyMembers)
    .innerJoin(families, eq(familyMembers.familyId, families.id))
    .leftJoin(familyUserRoles, and(eq(familyUserRoles.familyId, families.id), eq(familyUserRoles.userId, user.id)))
    .leftJoin(privacySettings, eq(privacySettings.familyId, families.id))
    .where(and(
      isNull(families.deletedAt),
      isNull(familyMembers.deletedAt),
      or(eq(families.ownerUserId, user.id), isNotNull(familyUserRoles.userId)),
      or(eq(familyMembers.isAlive, false), canSeeLiving)
    ))
    .orderBy(asc(familyMembers.fullName), asc(families.name), asc(familyMembers.id))

  return { members }
})
