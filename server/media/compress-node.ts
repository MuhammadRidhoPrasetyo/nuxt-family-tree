import type { H3Event } from 'h3'
import sharp from 'sharp'
import { maxImagePixels, type ImageCompressionOptions } from './image-options'

export function compressImage(_event: H3Event, data: Buffer, { maxDimension, quality }: ImageCompressionOptions) {
  return sharp(data, { animated: true, autoOrient: true, limitInputPixels: maxImagePixels })
    .resize({ width: maxDimension, height: maxDimension, fit: 'inside', withoutEnlargement: true })
    .webp({ quality })
    .toBuffer()
}
