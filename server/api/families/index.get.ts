import { and, desc, eq, isNull, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import { families, familyMembers, familyUserRoles, privacySettings } from '../../database/schema'
import { db } from '../../utils/db'
import { requireCurrentUser } from '../../utils/session'

const FamilySchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  description: z.string().nullable(),
  visibility: z.enum(['PRIVATE', 'INVITE_ONLY', 'PUBLIC']),
  createdAt: z.date(),
  updatedAt: z.date(),
  isShared: z.boolean(),
  role: z.enum(['OWNER', 'ADMIN', 'EDITOR', 'VIEWER']),
  memberCount: z.number().int().nonnegative()
})

export default defineEventHandler(async (event) => {
  const user = await requireCurrentUser(event)
  const canSeeLiving = sql`${families.ownerUserId} = ${user.id} OR ${familyUserRoles.role} IS DISTINCT FROM 'VIEWER' OR ${privacySettings.showLivingPeople} IS TRUE`

  const rows = await db
    .select({
      id: families.id,
      name: families.name,
      slug: families.slug,
      description: families.description,
      visibility: families.visibility,
      createdAt: families.createdAt,
      updatedAt: families.updatedAt,
      ownerUserId: families.ownerUserId,
      userRole: familyUserRoles.role,
      memberCount: sql<number>`(
        SELECT count(*)::int
        FROM ${familyMembers}
        WHERE ${familyMembers.familyId} = ${families.id}
          AND ${familyMembers.deletedAt} IS NULL
          AND (${familyMembers.isAlive} IS FALSE OR ${canSeeLiving})
      )`
    })
    .from(families)
    .leftJoin(familyUserRoles, and(eq(families.id, familyUserRoles.familyId), eq(familyUserRoles.userId, user.id)))
    .leftJoin(privacySettings, eq(privacySettings.familyId, families.id))
    .where(and(
      or(
        eq(families.ownerUserId, user.id),
        eq(familyUserRoles.userId, user.id)
      ),
      isNull(families.deletedAt)
    ))
    .orderBy(desc(families.updatedAt))

  const familiesList = rows.map(row => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    visibility: row.visibility,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    isShared: row.ownerUserId !== user.id,
    role: row.ownerUserId === user.id ? 'OWNER' : (row.userRole ?? 'VIEWER'),
    memberCount: Number(row.memberCount ?? 0)
  }))

  return {
    families: z.array(FamilySchema).parse(familiesList)
  }
})
