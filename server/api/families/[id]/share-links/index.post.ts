import { familyShareLinks } from '../../../../database/schema'
import { db } from '../../../../utils/db'
import { requireCurrentUser } from '../../../../utils/session'
import { parseUuidParam, requireFamilyRole } from '../../../../utils/api'
import { z } from 'zod'
import { parseWithZod } from '../../../../utils/api'

export default defineEventHandler(async (event) => {
  const user = await requireCurrentUser(event)
  const familyId = parseUuidParam(getRouterParam(event, 'id'), 'Family ID')
  await requireFamilyRole(familyId, user.id, ['OWNER', 'ADMIN'])
  const { duration } = parseWithZod(z.object({ duration: z.enum(['1h', '2h', 'forever']) }), await readBody(event))
  const expiresAt = duration === 'forever' ? null : new Date(Date.now() + (duration === '1h' ? 1 : 2) * 3600000)
  const token = crypto.randomUUID().replaceAll('-', '') + crypto.randomUUID().replaceAll('-', '')
  const [link] = await db.insert(familyShareLinks).values({ familyId, token, createdBy: user.id, expiresAt }).returning()
  setHeader(event, 'cache-control', 'no-store')
  return { link }
})
