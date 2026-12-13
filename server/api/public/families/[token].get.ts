import { and, eq, isNull } from 'drizzle-orm'
import { families, familyShareLinks, familyMembers, parentChildRelations, marriages, privacySettings } from '../../../database/schema'
import { db } from '../../../utils/db'
import { isFamilyShareActive, publicFamilyMember } from '../../../utils/familyShare'

export default defineEventHandler(async (event) => {
  setHeader(event, 'cache-control', 'no-store')
  setHeader(event, 'x-robots-tag', 'noindex, nofollow')
  const token = getRouterParam(event, 'token') || ''
  if (!/^[a-f0-9]{64}$/.test(token)) throw createError({ statusCode: 404, message: 'Tautan tidak ditemukan.' })
  const [row] = await db.select({
    link: { expiresAt: familyShareLinks.expiresAt, revokedAt: familyShareLinks.revokedAt },
    family: { id: families.id, name: families.name },
    treeVersion: families.treeVersion
  })
    .from(familyShareLinks).innerJoin(families, eq(families.id, familyShareLinks.familyId))
    .where(and(eq(familyShareLinks.token, token), isNull(families.deletedAt))).limit(1)
  if (!row) throw createError({ statusCode: 404, message: 'Tautan tidak ditemukan.' })
  if (!isFamilyShareActive(row.link)) {
    throw createError({ statusCode: 410, message: 'Tautan telah kedaluwarsa atau dicabut.' })
  }
  const etag = `W/"${row.treeVersion}"`
  setHeader(event, 'etag', etag)
  if (getHeader(event, 'if-none-match') === etag) return sendNoContent(event, 304)

  const familyId = row.family.id
  const [privacy] = await db.select().from(privacySettings).where(eq(privacySettings.familyId, familyId)).limit(1)
  const allMembers = await db.select({
    id: familyMembers.id, fullName: familyMembers.fullName, nickname: familyMembers.nickname,
    gender: familyMembers.gender, isAlive: familyMembers.isAlive, photoUrl: familyMembers.photoUrl,
    birthDate: familyMembers.birthDate, deathDate: familyMembers.deathDate,
    positionX: familyMembers.positionX, positionY: familyMembers.positionY
  }).from(familyMembers).where(and(eq(familyMembers.familyId, familyId), isNull(familyMembers.deletedAt)))
  const members = allMembers.map(member => publicFamilyMember(member, privacy)).filter(member => member !== null)
  const ids = new Set(members.map(member => member.id))
  const relations = (await db.select({ id: parentChildRelations.id, parentId: parentChildRelations.parentId, childId: parentChildRelations.childId, parentRole: parentChildRelations.parentRole })
    .from(parentChildRelations).where(eq(parentChildRelations.familyId, familyId)))
    .filter(relation => ids.has(relation.parentId) && ids.has(relation.childId))
  const partners = (await db.select({ id: marriages.id, partner1Id: marriages.partner1Id, partner2Id: marriages.partner2Id })
    .from(marriages).where(eq(marriages.familyId, familyId)))
    .filter(marriage => ids.has(marriage.partner1Id) && ids.has(marriage.partner2Id))
  return { family: row.family, expiresAt: row.link.expiresAt, treeVersion: row.treeVersion, members, relations, marriages: partners }
})
