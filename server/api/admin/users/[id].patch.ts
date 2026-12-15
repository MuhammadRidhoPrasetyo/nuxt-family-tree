import { and, eq, ne, sql } from 'drizzle-orm'
import { DatabaseError } from 'pg'
import { updateUserSchema } from '#shared/utils/create-user'
import { user } from '../../../database/schema'
import { ok, parseWithZod } from '../../../utils/api'
import { db } from '../../../utils/db'
import { requireAdminUser } from '../../../utils/session'

export default defineEventHandler(async (event) => {
  const admin = await requireAdminUser(event)
  const id = getRouterParam(event, 'id', { decode: true })
  if (!id) {
    throw createError({ statusCode: 400, message: 'ID pengguna wajib diisi.' })
  }

  const { name, email } = parseWithZod(updateUserSchema, await readBody(event))

  try {
    const [updatedUser] = await db.update(user)
      .set({
        name,
        email,
        emailVerified: sql`case when ${user.email} = ${email} then ${user.emailVerified} else false end`,
        updatedAt: new Date()
      })
      .where(and(
        eq(user.id, id),
        ne(user.status, 'DELETED'),
        admin.role === 'SUPER_ADMIN' ? undefined : ne(user.role, 'SUPER_ADMIN')
      ))
      .returning({ id: user.id, name: user.name, email: user.email, emailVerified: user.emailVerified })

    if (!updatedUser) {
      throw createError({ statusCode: 404, message: 'Pengguna tidak ditemukan.' })
    }

    return ok({ user: updatedUser })
  } catch (error) {
    const cause = error instanceof Error ? error.cause : undefined
    if (cause instanceof DatabaseError && cause.code === '23505' && cause.constraint === 'user_email_unique') {
      throw createError({ statusCode: 409, statusMessage: 'Conflict', message: 'Email sudah terdaftar.' })
    }
    throw error
  }
})
