import { and, eq, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { familyProfileSchema } from '#shared/utils/family-profile'
import { families } from '../../../database/schema'
import { db } from '../../../utils/db'
import { requireCurrentUser } from '../../../utils/session'

const updateFamilySchema = familyProfileSchema.extend({
  slug: z.string().trim().min(2).max(180).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
}).partial().refine(fields => Object.values(fields).some(value => value !== undefined), {
  message: 'Sertakan setidaknya satu informasi keluarga yang ingin diperbarui.'
})

export default defineEventHandler(async (event) => {
  const user = await requireCurrentUser(event)
  const id = getRouterParam(event, 'id')

  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'Family id is required' })
  }

  const body = await readValidatedBody(event, data => updateFamilySchema.parse(data))

  const [family] = await db
    .update(families)
    .set({
      ...body,
      description: body.description === '' ? null : body.description,
      updatedAt: new Date()
    })
    .where(and(
      eq(families.id, id),
      eq(families.ownerUserId, user.id),
      isNull(families.deletedAt)
    ))
    .returning()

  if (!family) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Family not found',
      message: 'Family tree tidak ditemukan.'
    })
  }

  return { family }
})
