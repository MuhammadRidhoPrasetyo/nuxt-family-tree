import { requireCurrentUser } from '../../utils/session'
import { ok } from '../../utils/api'
import { stageMediaFile } from '../../utils/mediaStorage'
import { prepareUploadedFile } from '../../utils/upload'

export default defineEventHandler(async (event) => {
  const user = await requireCurrentUser(event)

  const formData = await readMultipartFormData(event)
  if (!formData || formData.length === 0) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'Tidak ada file yang diunggah.'
    })
  }

  const file = formData.find((f) => f.name === 'file')
  if (!file || !file.filename || !file.data) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'File bukti transfer tidak ditemukan.'
    })
  }

  const proof = await prepareUploadedFile(event, file, {
    allowedKinds: ['image', 'pdf'],
    maxSize: 5 * 1024 * 1024,
    image: { maxDimension: 2048, quality: 90 }
  })

  const newFilename = `donation-proof-staged-${crypto.randomUUID()}${proof.extension}`
  await stageMediaFile(event, 'donation-proofs', newFilename, proof, [user.id])

  return ok({
    url: `/api/donations/proofs/${newFilename}`
  })
})
