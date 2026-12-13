import path from 'path'
import { eq } from 'drizzle-orm'
import { donations } from '../../../database/schema'
import { db } from '../../../utils/db'
import { readMediaFile } from '../../../utils/mediaStorage'
import { requireCurrentUser } from '../../../utils/session'

const contentTypes: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf'
}

export default defineEventHandler(async (event) => {
  const currentUser = await requireCurrentUser(event)
  const filename = getRouterParam(event, 'filename')

  if (!filename || filename.includes('/') || filename.includes('\\')) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'Nama file tidak valid.'
    })
  }

  const proofUrl = `/api/donations/proofs/${filename}`
  const [donation] = await db
    .select({
      id: donations.id,
      userId: donations.userId
    })
    .from(donations)
    .where(eq(donations.proofFileUrl, proofUrl))
    .limit(1)

  if (!donation) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Not Found'
    })
  }

  const canView = currentUser.role === 'ADMIN' || currentUser.role === 'SUPER_ADMIN' || donation.userId === currentUser.id
  if (!canView) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Forbidden',
      message: 'Anda tidak memiliki akses ke file ini.'
    })
  }

  const stream = await readMediaFile(event, 'donation-proofs', filename)
  if (!stream) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Not Found'
    })
  }

  const ext = path.extname(filename).toLowerCase()
  setHeader(event, 'content-type', contentTypes[ext] || 'application/octet-stream')
  setHeader(event, 'cache-control', 'private, no-store')
  return sendStream(event, stream)
})

