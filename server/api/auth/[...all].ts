import { getAuth } from '../../utils/auth'
import { requireCurrentUser } from '../../utils/session'

const profileMutations = new Set(['/api/auth/update-user', '/api/auth/change-email', '/api/auth/change-password'])

export default defineEventHandler(async (event) => {
  if (getMethod(event) === 'POST' && profileMutations.has(getRequestURL(event).pathname.replace(/\/$/, ''))) {
    await requireCurrentUser(event)
  }

  return getAuth(event).handler(toWebRequest(event))
})

