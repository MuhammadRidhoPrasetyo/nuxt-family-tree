import { and, eq, isNotNull } from 'drizzle-orm'
import { account } from '../database/schema'
import { getAuthConfig } from '../utils/authConfig'
import { db } from '../utils/db'
import { requireCurrentUser } from '../utils/session'

export default defineEventHandler(async (event) => {
  setHeader(event, 'cache-control', 'private, no-store')
  const user = await requireCurrentUser(event)
  const [credential] = await db.select({ id: account.id })
    .from(account)
    .where(and(eq(account.userId, user.id), eq(account.providerId, 'credential'), isNotNull(account.password)))
    .limit(1)

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      image: user.image
    },
    hasPassword: !!credential,
    emailDelivery: getAuthConfig(event).email.mode
  }
})
