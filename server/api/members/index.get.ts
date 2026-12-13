import { and, asc, eq, isNotNull, isNull, or, sql } from 'drizzle-orm'
import { families, familyMembers, familyUserRoles, privacySettings } from '../../database/schema'
import { db } from '../../utils/db'
import { requireCurrentUser } from '../../utils/session'

export default defineEventHandler(async (event) => {
  setHeader(event, 'cache-control', 'private, no-store')
  const user = await requireCurrentUser(event)
  const canSeeLiving = sql`${familyUserRoles.role} IS DISTINCT FROM 'VIEWER' OR ${privacySettings.showLivingPeople} IS TRUE`
  const canSeeBirth = sql`${familyUserRoles.role} IS DISTINCT FROM 'VIEWER' OR ${privacySettings.showBirthDate} IS TRUE`

  const members = await db
    .select({
      id: familyMembers.id,
      familyId: families.id,
      familyName: families.name,
      fullName: familyMembers.fullName,
      nickname: familyMembers.nickname,
      gender: familyMembers.gender,
      birthPlace: sql<string | null>`CASE WHEN ${canSeeBirth} THEN ${familyMembers.birthPlace} END`,
      birthDate: sql<string | null>`CASE WHEN ${canSeeBirth} THEN ${familyMembers.birthDate}::text END`,
      occupation: familyMembers.occupation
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
