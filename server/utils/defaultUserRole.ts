import { eq } from 'drizzle-orm'
import { roles, userRoles } from '../database/schema'
import type { db } from './db'

export async function assignDefaultUserRole(database: Pick<typeof db, 'insert' | 'query'>, userId: string) {
  await database.insert(roles).values({
    name: 'USER',
    description: 'Default user role'
  }).onConflictDoNothing({ target: roles.name })

  const role = await database.query.roles.findFirst({
    where: eq(roles.name, 'USER')
  })

  if (!role) {
    throw new Error('Failed to find default user role')
  }

  await database.insert(userRoles).values({ userId, roleId: role.id })
}
