import type { H3Event } from 'h3'
import { maxImagePixels, type ImageCompressionOptions } from './image-options'

type ImagesBinding = {
  info(stream: ReadableStream): Promise<{ width: number, height: number }>
  input(stream: ReadableStream): {
    transform(options: { width: number, height: number, fit: 'scale-down' }): {
      output(options: { format: 'image/webp', quality: number, anim: boolean }): Promise<{ response(): Response }>
    }
  }
}

export async function compressImage(event: H3Event, data: Buffer, { maxDimension, quality, animated = true }: ImageCompressionOptions) {
  const images = event.context.cloudflare?.env?.IMAGES as ImagesBinding | undefined
  if (!images) {
    throw createError({
      statusCode: 503,
      statusMessage: 'Service Unavailable',
      message: 'Binding Cloudflare Images (IMAGES) belum dikonfigurasi.'
    })
  }

  const input = () => new ReadableStream({
    start(controller) {
      controller.enqueue(data)
      controller.close()
    }
  })

  const { width, height } = await images.info(input())
  if (width * height > maxImagePixels) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'Resolusi gambar terlalu besar.'
    })
  }

  const transformed = await images.input(input())
    .transform({ width: maxDimension, height: maxDimension, fit: 'scale-down' })
    .output({ format: 'image/webp', quality, anim: animated })

  const response = transformed.response()
  if (!response.ok || response.headers.get('content-type') !== 'image/webp') {
    throw new Error('Cloudflare Images did not return WebP')
  }

  return Buffer.from(await response.arrayBuffer())
}
