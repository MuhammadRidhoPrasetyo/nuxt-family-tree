import { requireCurrentUser } from '../../../../utils/session'
import { ok, parseUuidParam, requireFamilyRole } from '../../../../utils/api'
import { writeMediaFile } from '../../../../utils/mediaStorage'
import { prepareUploadedFile } from '../../../../utils/upload'

export default defineEventHandler(async (event) => {
  const user = await requireCurrentUser(event)
  const familyId = parseUuidParam(getRouterParam(event, 'id'), 'ID Keluarga')
  await requireFamilyRole(familyId, user.id, ['OWNER', 'ADMIN', 'EDITOR'])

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
      message: 'File tidak ditemukan.'
    })
  }

  const image = await prepareUploadedFile(event, file, {
    allowedKinds: ['image'],
    maxSize: 5 * 1024 * 1024,
    image: { maxDimension: 1024, quality: 80 }
  })

  const newFilename = `${crypto.randomUUID()}${image.extension}`
  await writeMediaFile(event, 'uploads', newFilename, image)

  return ok({
    url: `/uploads/${newFilename}`
  })
})
