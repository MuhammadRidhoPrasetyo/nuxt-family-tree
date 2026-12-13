import { inArray, sql } from 'drizzle-orm'
import { z } from 'zod'
import { donations, familyMembers, mediaFiles } from '../../database/schema'
import { parseWithZod } from '../../utils/api'
import { db } from '../../utils/db'
import { listMediaFiles } from '../../utils/mediaStorage'
import { requireCurrentUser } from '../../utils/session'

const querySchema = z.object({
  directory: z.enum(['uploads', 'donation-proofs']).default('uploads'),
  cursor: z.string().max(4096).optional()
})

const managedFilename = /^(?:(?:member-photo-|donation-proof-(?:staged-)?)?[a-f0-9-]{36})\.(?:jpe?g|png|gif|webp|pdf)$/i
const gracePeriod = 7 * 24 * 60 * 60 * 1000

const withoutHostOrQuery = (column: typeof familyMembers.photoUrl | typeof mediaFiles.filePath) =>
  sql<string>`regexp_replace(split_part(split_part(${column}, '?', 1), '#', 1), '^(https?:)?//[^/]+', '', 'i')`

export default defineEventHandler(async (event) => {
  setHeader(event, 'cache-control', 'private, no-store')
  const user = await requireCurrentUser(event)
  if (user.role !== 'SUPER_ADMIN') throw createError({ statusCode: 403, message: 'Akses super admin diperlukan.' })

  const { directory, cursor } = parseWithZod(querySchema, getQuery(event))
  const page = await listMediaFiles(event, directory, cursor)
  const ageCutoff = Date.now() - gracePeriod
  const candidates = page.objects.filter(object =>
    object.uploaded.getTime() < ageCutoff && managedFilename.test(object.key.slice(directory.length + 1))
  )

  const filename = (value: string) => value.slice(value.lastIndexOf('/') + 1)
  const urlPrefix = directory === 'uploads' ? '/uploads/' : '/api/donations/proofs/'
  const urlFor = (key: string) => urlPrefix + filename(key)
  const used = new Set<string>()

  if (candidates.length) {
    const urls = candidates.map(object => urlFor(object.key))
    const paths = withoutHostOrQuery(mediaFiles.filePath)
    const filePaths = candidates.flatMap(object => [object.key, '/' + object.key, urlFor(object.key), filename(object.key)])
    const registered = await db.select({ path: paths }).from(mediaFiles).where(inArray(paths, filePaths))
    for (const { path } of registered) used.add(urlFor(path))

    if (directory === 'uploads') {
      const photoPath = withoutHostOrQuery(familyMembers.photoUrl)
      const photos = await db.select({ path: photoPath }).from(familyMembers).where(inArray(photoPath, urls))
      for (const { path } of photos) used.add(path)
    } else {
      const proofs = await db.select({ path: donations.proofFileUrl }).from(donations)
        .where(inArray(donations.proofFileUrl, urls))
      for (const { path } of proofs) if (path) used.add(path)
    }
  }

  const unreferenced = candidates.filter(object => !used.has(urlFor(object.key)))
  return {
    directory,
    scanned: page.objects.length,
    nextCursor: page.truncated ? page.cursor : null,
    candidateBytes: unreferenced.reduce((total, object) => total + object.size, 0),
    candidates: unreferenced
  }
})
