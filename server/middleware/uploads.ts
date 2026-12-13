import path from 'path'
import { readMediaFile } from '../utils/mediaStorage'

const contentTypes: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp'
}

export default defineEventHandler(async (event) => {
  const requestPath = event.path.split('?')[0]

  if (!requestPath.startsWith('/uploads/')) {
    return
  }

  const filename = decodeURIComponent(requestPath.replace('/uploads/', ''))
  if (filename.startsWith('donation-proof-')) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Not Found'
    })
  }

  const stream = await readMediaFile(event, 'uploads', filename)
  if (!stream) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Not Found'
    })
  }

  const ext = path.extname(filename).toLowerCase()
  setHeader(event, 'content-type', contentTypes[ext] || 'application/octet-stream')
  setHeader(event, 'x-content-type-options', 'nosniff')
  setHeader(event, 'cache-control', 'public, max-age=31536000, immutable')
  return sendStream(event, stream)
})
