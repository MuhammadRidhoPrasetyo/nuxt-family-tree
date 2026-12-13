import { and, desc, eq, isNull } from 'drizzle-orm'
import { invitations, families, user } from '../../database/schema'
import { db } from '../../utils/db'
import { requireCurrentUser } from '../../utils/session'

export default defineEventHandler(async (event) => {
  setHeader(event, 'cache-control', 'private, no-store')
  const currentUser = await requireCurrentUser(event)

  const rows = await db
    .select({
      id: invitations.id,
      email: invitations.email,
      role: invitations.role,
      expiredAt: invitations.expiredAt,
      createdAt: invitations.createdAt,
      familyId: families.id,
      familyName: families.name,
      familySlug: families.slug,
      familyDescription: families.description,
      familyVisibility: families.visibility,
      inviterName: user.name,
      inviterImage: user.image
    })
    .from(invitations)
    .innerJoin(families, eq(invitations.familyId, families.id))
    .innerJoin(user, eq(invitations.invitedBy, user.id))
    .where(
      and(
        eq(invitations.email, currentUser.email),
        isNull(invitations.acceptedAt),
        isNull(families.deletedAt)
      )
    )
    .orderBy(desc(invitations.createdAt))

  return {
    invitations: rows
  }
})
