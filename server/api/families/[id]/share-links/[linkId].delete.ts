import { familyShareLinks } from '../../../../database/schema'
import { db } from '../../../../utils/db'
import { requireCurrentUser } from '../../../../utils/session'
import { parseUuidParam, requireFamilyRole } from '../../../../utils/api'
import { and, eq } from 'drizzle-orm'

export default defineEventHandler(async (event) => {
  const user = await requireCurrentUser(event)
  const familyId = parseUuidParam(getRouterParam(event, 'id'), 'Family ID')
  const linkId = parseUuidParam(getRouterParam(event, 'linkId'), 'Share link ID')
  await requireFamilyRole(familyId, user.id, ['OWNER', 'ADMIN'])
  const [link] = await db.update(familyShareLinks).set({ revokedAt: new Date() })
    .where(and(eq(familyShareLinks.id, linkId), eq(familyShareLinks.familyId, familyId))).returning({ id: familyShareLinks.id })
  if (!link) throw createError({ statusCode: 404, message: 'Tautan tidak ditemukan.' })
  return { success: true }
})
