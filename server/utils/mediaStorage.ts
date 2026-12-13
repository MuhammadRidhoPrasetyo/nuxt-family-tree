import { createReadStream, promises as fs } from 'node:fs'
import path from 'node:path'
import type { H3Event } from 'h3'

const localDirectories = {
  uploads: ['app/public/uploads', 'public/uploads'],
  'donation-proofs': ['storage/private/donation-proofs']
} as const

type MediaDirectory = keyof typeof localDirectories

type MediaBucket = {
  put(key: string, data: Uint8Array, options: { httpMetadata: { contentType: string } }): Promise<unknown>
  get(key: string): Promise<{ body: ReadableStream } | null>
  head(key: string): Promise<object | null>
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

export async function writeMediaFile(
  event: H3Event,
  directory: MediaDirectory,
  filename: string,
  file: { data: Buffer, mimeType: string }
) {
  const key = mediaKey(directory, filename)
  const bucket = getMediaBucket(event)
  if (bucket) {
    await bucket.put(key, file.data, { httpMetadata: { contentType: file.mimeType } })
    return
  }

  const base = path.resolve(process.cwd(), localDirectories[directory][0])
  await fs.mkdir(base, { recursive: true })
  await fs.writeFile(path.join(base, filename), file.data)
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
