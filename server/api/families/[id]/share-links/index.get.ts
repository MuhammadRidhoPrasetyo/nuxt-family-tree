import { familyShareLinks } from '../../../../database/schema'
import { db } from '../../../../utils/db'
import { requireCurrentUser } from '../../../../utils/session'
import { parseUuidParam, requireFamilyRole } from '../../../../utils/api'
import { desc, eq } from 'drizzle-orm'

export default defineEventHandler(async (event) => {
  const user = await requireCurrentUser(event)
  const familyId = parseUuidParam(getRouterParam(event, 'id'), 'Family ID')
  await requireFamilyRole(familyId, user.id, ['OWNER', 'ADMIN'])
  setHeader(event, 'cache-control', 'no-store')
  const links = await db.select().from(familyShareLinks)
    .where(eq(familyShareLinks.familyId, familyId)).orderBy(desc(familyShareLinks.createdAt))
  return { links }
})
