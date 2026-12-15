import { and, eq, inArray, ne } from 'drizzle-orm'
import { session, user } from '../../../database/schema'
import { ok } from '../../../utils/api'
import { db } from '../../../utils/db'
import { requireAdminUser } from '../../../utils/session'

export default defineEventHandler(async (event) => {
  const admin = await requireAdminUser(event)
  const id = getRouterParam(event, 'id', { decode: true })
  if (!id) {
    throw createError({ statusCode: 400, message: 'ID pengguna wajib diisi.' })
  }
  if (id === admin.id) {
    throw createError({ statusCode: 403, message: 'Anda tidak dapat menghapus akun sendiri.' })
  }

  await db.transaction(async (tx) => {
    // Lock both accounts in ID order so simultaneous deletes cannot remove both admins.
    const accounts = await tx.select({ id: user.id, role: user.role, status: user.status })
      .from(user)
      .where(inArray(user.id, [admin.id, id]))
      .orderBy(user.id)
      .for('update')

    const actingAdmin = accounts.find(account => account.id === admin.id)
    if (actingAdmin?.status !== 'ACTIVE' || actingAdmin.role === 'USER') {
      throw createError({ statusCode: 403, message: 'Akun admin tidak dapat menghapus pengguna.' })
    }

    const [deletedUser] = await tx.update(user)
      .set({ status: 'DELETED', updatedAt: new Date() })
      .where(and(
        eq(user.id, id),
        ne(user.status, 'DELETED'),
        actingAdmin.role === 'SUPER_ADMIN' ? undefined : ne(user.role, 'SUPER_ADMIN')
      ))
      .returning({ id: user.id })

    if (!deletedUser) {
      throw createError({ statusCode: 404, message: 'Pengguna tidak ditemukan.' })
    }

    await tx.delete(session).where(eq(session.userId, id))
  })

  return ok({ success: true })
})
