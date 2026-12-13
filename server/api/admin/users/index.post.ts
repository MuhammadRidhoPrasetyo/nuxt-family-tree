import { hashPassword } from 'better-auth/crypto'
import { createUserSchema } from '#shared/utils/create-user'
import { account, user } from '../../../database/schema'
import { ok, parseWithZod } from '../../../utils/api'
import { db } from '../../../utils/db'
import { assignDefaultUserRole } from '../../../utils/defaultUserRole'
import { requireAdminUser } from '../../../utils/session'

export default defineEventHandler(async (event) => {
  await requireAdminUser(event)
  const { name, email, password } = parseWithZod(createUserSchema, await readBody(event))
  const passwordHash = await hashPassword(password)

  const createdUser = await db.transaction(async (tx) => {
    const [newUser] = await tx.insert(user).values({
      id: crypto.randomUUID(),
      name,
      email
    }).onConflictDoNothing({ target: user.email }).returning()

    if (!newUser) {
      throw createError({
        statusCode: 409,
        statusMessage: 'Conflict',
        message: 'Email sudah terdaftar.'
      })
    }

    await tx.insert(account).values({
      id: crypto.randomUUID(),
      userId: newUser.id,
      accountId: newUser.id,
      providerId: 'credential',
      password: passwordHash
    })
    await assignDefaultUserRole(tx, newUser.id)

    return newUser
  })

  setResponseStatus(event, 201)
  return ok({ user: createdUser })
})
