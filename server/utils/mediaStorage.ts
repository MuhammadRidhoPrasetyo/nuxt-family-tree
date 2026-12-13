import { createReadStream, promises as fs } from 'node:fs'
import path from 'node:path'
import type { H3Event } from 'h3'

const localDirectories = {
  uploads: ['storage/private/member-photos', 'app/public/uploads', 'public/uploads'],
  'donation-proofs': ['storage/private/donation-proofs']
} as const

export type MediaDirectory = keyof typeof localDirectories
type MediaFile = { data: Uint8Array, mimeType: string }

type MediaBucket = {
  put(key: string, data: Uint8Array, options: { httpMetadata: { contentType: string } }): Promise<unknown>
  get(key: string): Promise<{
    body: ReadableStream
    uploaded: Date
    httpMetadata?: { contentType?: string }
    arrayBuffer(): Promise<ArrayBuffer>
  } | null>
  head(key: string): Promise<object | null>
  delete(key: string): Promise<void>
  list(options: { prefix: string, cursor?: string, limit: number }): Promise<{
    objects: Array<{ key: string, size: number, uploaded: Date }>
    truncated: boolean
    cursor?: string
  }>
}

const uploadTtl = 2 * 24 * 60 * 60 * 1000
const memberPhotoPattern = /^\/uploads\/(member-photo-[a-f0-9-]{36}\.webp)$/

export function memberPhotoFilename(url?: string | null) {
  return url?.match(memberPhotoPattern)?.[1]
}

function getMediaBucket(event: H3Event) {
  const cloudflare = event.context.cloudflare
  if (!cloudflare) return

  const bucket = cloudflare.env?.FAMILY_MEDIA as MediaBucket | undefined
  if (!bucket) {
    throw createError({
      statusCode: 503,
      statusMessage: 'Service Unavailable',
      message: 'Binding Cloudflare R2 (FAMILY_MEDIA) belum dikonfigurasi.'
    })
  }

  return bucket
}

function mediaKey(directory: MediaDirectory, filename: string) {
  if (!filename || filename === '.' || filename === '..' || /[/\\\u0000]/.test(filename)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'Nama file tidak valid.'
    })
  }

  return `${directory}/${filename}`
}

async function findLocalMedia(directory: MediaDirectory, filename: string) {
  for (const base of localDirectories[directory]) {
    const filePath = path.resolve(process.cwd(), base, filename)
    const file = await fs.stat(filePath).catch(() => null)
    if (file?.isFile()) return filePath
  }
}

async function pendingMediaKey(directory: MediaDirectory, filename: string, owner: readonly string[]) {
  const bytes = new TextEncoder().encode(JSON.stringify(owner))
  const scope = Buffer.from(await crypto.subtle.digest('SHA-256', bytes)).toString('hex')
  return `pending/${scope}/${mediaKey(directory, filename)}`
}

async function writeLocalFile(filePath: string, data: Uint8Array) {
  await fs.mkdir(path.dirname(filePath), { recursive: true })
  await fs.writeFile(filePath, data)
}

export async function stageMediaFile(
  event: H3Event, directory: MediaDirectory, filename: string, file: MediaFile, owner: readonly string[]
) {
  const key = await pendingMediaKey(directory, filename, owner)
  const bucket = getMediaBucket(event)
  if (bucket) {
    await bucket.put(key, file.data, { httpMetadata: { contentType: file.mimeType } })
  } else {
    await writeLocalFile(path.join('storage/private', key), file.data)
  }
}

export async function promoteStagedMedia(
  event: H3Event, directory: MediaDirectory, filename: string, owner: readonly string[]
) {
  const destination = mediaKey(directory, filename)
  const key = await pendingMediaKey(directory, filename, owner)
  const bucket = getMediaBucket(event)
  if (bucket) {
    const object = await bucket.get(key)
    if (!object) return
    if (Date.now() - object.uploaded.getTime() >= uploadTtl) {
      await object.body.cancel()
      return
    }
    await bucket.put(destination, new Uint8Array(await object.arrayBuffer()), {
      httpMetadata: { contentType: object.httpMetadata?.contentType || 'application/octet-stream' }
    })
    return () => bucket.delete(key)
  }

  const stagedPath = path.join('storage/private', key)
  const stat = await fs.stat(stagedPath).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error
  })
  if (!stat || Date.now() - stat.mtimeMs >= uploadTtl) return
  const finalPath = path.join(localDirectories[directory][0], filename)
  await fs.mkdir(path.dirname(finalPath), { recursive: true })
  await fs.copyFile(stagedPath, finalPath)
  return () => fs.rm(stagedPath, { force: true })
}

export async function promoteMemberPhoto(
  event: H3Event, url: string | null | undefined, userId: string, familyId: string
) {
  const filename = memberPhotoFilename(url)
  if (!filename) return
  const discard = await promoteStagedMedia(event, 'uploads', filename, [userId, familyId])
  if (!discard) {
    throw createError({ statusCode: 400, message: 'Unggahan foto tidak tersedia. Unggah ulang foto tersebut.' })
  }
  return discard
}

export async function discardStagedMedia(discard?: () => Promise<void>) {
  await discard?.().catch(error => console.error('Failed to remove staged media', error))
}

export async function listMediaFiles(event: H3Event, directory: MediaDirectory, cursor?: string) {
  const bucket = getMediaBucket(event)
  if (!bucket) throw createError({ statusCode: 503, message: 'Inventaris media membutuhkan bucket R2.' })
  return bucket.list({ prefix: `${directory}/`, cursor, limit: 250 })
}

export async function readMediaFile(event: H3Event, directory: MediaDirectory, filename: string) {
  const key = mediaKey(directory, filename)
  const bucket = getMediaBucket(event)
  if (bucket) return (await bucket.get(key))?.body

  const filePath = await findLocalMedia(directory, filename)
  return filePath ? createReadStream(filePath) : undefined
}

export async function mediaFileExists(event: H3Event, directory: MediaDirectory, filename: string) {
  const key = mediaKey(directory, filename)
  const bucket = getMediaBucket(event)
  return bucket ? Boolean(await bucket.head(key)) : Boolean(await findLocalMedia(directory, filename))
}
