import { and, eq, isNull } from 'drizzle-orm'
import { familyMembers, privacySettings } from '../../../../database/schema'
import { parseUuidParam, requireFamilyRole } from '../../../../utils/api'
import { db } from '../../../../utils/db'
import { visibleFamilyMember } from '../../../../utils/familyMemberPrivacy'
import { requireCurrentUser } from '../../../../utils/session'

export default defineEventHandler(async (event) => {
  setHeader(event, 'cache-control', 'private, no-store')
  const user = await requireCurrentUser(event)
  const familyId = parseUuidParam(getRouterParam(event, 'id'), 'ID keluarga')
  const memberId = parseUuidParam(getRouterParam(event, 'memberId'), 'ID anggota')
  const { role } = await requireFamilyRole(familyId, user.id, ['OWNER', 'ADMIN', 'EDITOR', 'VIEWER'])

  const [row] = await db.select({ member: familyMembers, privacy: privacySettings })
    .from(familyMembers)
    .leftJoin(privacySettings, eq(familyMembers.familyId, privacySettings.familyId))
    .where(and(eq(familyMembers.id, memberId), eq(familyMembers.familyId, familyId), isNull(familyMembers.deletedAt)))
    .limit(1)

  const member = row && (role === 'VIEWER' ? visibleFamilyMember(row.member, row.privacy ?? undefined) : row.member)
  if (!member) throw createError({ statusCode: 404, message: 'Anggota keluarga tidak ditemukan.' })
  return { member }
})
