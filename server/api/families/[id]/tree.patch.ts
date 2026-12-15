import { and, eq, inArray, isNull, or, sql } from 'drizzle-orm'
import { getHeader, getRequestIP } from 'h3'
import { relationMemberIds, treeEditSchema, type MemberProfile } from '#shared/utils/familyTreeEdit'
import {
  auditLogs, families, familyMembers, familyTreeNodePreferences, familyTreeSaves,
  familyUserRoles, marriages, parentChildRelations
} from '../../../database/schema'
import { parseUuidParam, parseWithZod } from '../../../utils/api'
import { db } from '../../../utils/db'
import { discardStagedMedia, promoteMemberPhoto } from '../../../utils/mediaStorage'
import { requireCurrentUser } from '../../../utils/session'

type AuditEntry = Pick<typeof auditLogs.$inferInsert, 'action' | 'tableName' | 'recordId' | 'oldValue' | 'newValue'>
type MemberValues = Partial<typeof familyMembers.$inferInsert>

function profileValues(profile: Partial<MemberProfile>, wasAlive = true): MemberValues {
  const { birthDate, deathDate, deathPlace, ...fields } = profile
  const values: MemberValues = Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [key, value === '' ? null : value])
  )
  if (birthDate !== undefined) values.birthDate = birthDate ? new Date(birthDate) : null
  if (profile.isAlive ?? wasAlive) {
    values.deathDate = null
    values.deathPlace = null
  } else {
    if (deathDate !== undefined) values.deathDate = deathDate ? new Date(deathDate) : null
    if (deathPlace !== undefined) values.deathPlace = deathPlace || null
  }
  return values
}

function conflict() {
  return createError({ statusCode: 409, message: 'Pohon sudah berubah. Tinjau versi terbaru sebelum menyimpan.' })
}

function invalid(message: string) {
  return createError({ statusCode: 422, message })
}

function postgresCode(error: unknown): string | undefined {
  const candidate = error as { code?: string, cause?: unknown } | undefined
  return candidate?.code ?? (candidate?.cause ? postgresCode(candidate.cause) : undefined)
}

function checkUnique(ids: string[]) {
  if (new Set(ids).size !== ids.length) throw invalid('Ada perubahan yang berulang untuk anggota yang sama.')
}

function hasPath(graph: Map<string, string[]>, start: string, end: string) {
  const visited = new Set<string>()
  const pending = [start]
  while (pending.length) {
    const id = pending.pop()!
    if (id === end) return true
    if (visited.has(id)) continue
    visited.add(id)
    pending.push(...(graph.get(id) ?? []))
  }
  return false
}

export default defineEventHandler(async (event) => {
  const user = await requireCurrentUser(event)
  const familyId = parseUuidParam(getRouterParam(event, 'id'), 'ID keluarga')
  const changes = parseWithZod(treeEditSchema, await readBody(event))
  const payload = new TextEncoder().encode(JSON.stringify(changes))
  const fingerprint = Buffer.from(await crypto.subtle.digest('SHA-256', payload)).toString('hex')

  const createdIds = new Set(changes.created.map(member => member.id))
  const removedIds = new Set(changes.removed)
  const positions = new Map(changes.positions.map(position => [position.id, position]))
  checkUnique([...changes.created.map(member => member.id), ...changes.updated.map(member => member.id), ...changes.removed])
  checkUnique(changes.positions.map(position => position.id))
  checkUnique(changes.preferences.map(preference => preference.id))
  const touchedIds = new Set([
    ...changes.updated.map(member => member.id),
    ...positions.keys(),
    ...changes.preferences.map(preference => preference.id),
    ...changes.relations.flatMap(relation => [...relationMemberIds(relation)])
  ])
  if ([...touchedIds].some(id => removedIds.has(id))) {
    throw invalid('Anggota yang dihapus masih dipakai dalam perubahan lain.')
  }

  const promotePhoto = async (url: string, discards: Array<() => Promise<void>>) => {
    const discard = await promoteMemberPhoto(event, url, user.id, familyId)
    if (discard) discards.push(discard)
  }

  const save = () => db.transaction(async (tx) => {
    const discards: Array<() => Promise<void>> = []
    const [family] = await tx.select({ ownerId: families.ownerUserId, version: families.treeVersion })
      .from(families).where(and(eq(families.id, familyId), isNull(families.deletedAt))).limit(1)
    if (!family) throw createError({ statusCode: 404, message: 'Pohon keluarga tidak ditemukan.' })

    const [membership] = await tx.select({ role: familyUserRoles.role }).from(familyUserRoles)
      .where(and(eq(familyUserRoles.familyId, familyId), eq(familyUserRoles.userId, user.id))).for('share')
    const role = membership?.role ?? (family.ownerId === user.id ? 'OWNER' : null)
    if (role !== 'OWNER' && role !== 'ADMIN' && role !== 'EDITOR') {
      throw createError({ statusCode: 403, message: 'Anda tidak memiliki izin untuk mengedit pohon ini.' })
    }

    const [receipt] = await tx.select().from(familyTreeSaves).where(eq(familyTreeSaves.id, changes.requestId))
    if (receipt) {
      if (receipt.familyId !== familyId || receipt.userId !== user.id || receipt.fingerprint !== fingerprint) {
        throw invalid('ID penyimpanan sudah digunakan. Coba simpan kembali.')
      }
      return { version: receipt.version, discards }
    }
    if (family.version !== changes.version) throw conflict()

    const existingIds = [...new Set([...touchedIds, ...removedIds])].filter(id => !createdIds.has(id))
    const activeFamilyMembers = and(eq(familyMembers.familyId, familyId), isNull(familyMembers.deletedAt))
    const existing = existingIds.length
      ? await tx.select().from(familyMembers).where(and(activeFamilyMembers, inArray(familyMembers.id, existingIds)))
      : []
    const members = new Map(existing.map(member => [member.id, member]))
    if (members.size !== existingIds.length) throw invalid('Salah satu anggota sudah tidak tersedia di keluarga ini.')

    const parentLinks = changes.relations.filter(relation => relation.type === 'PARENT_CHILD')
    const partnerLinks = changes.relations.filter(relation => relation.type === 'MARRIAGE')
    if (parentLinks.length) {
      const current = await tx.select().from(parentChildRelations).where(eq(parentChildRelations.familyId, familyId))
      const graph = new Map<string, string[]>()
      const addEdge = (from: string, to: string) => graph.set(from, [...(graph.get(from) ?? []), to])
      for (const edge of current) {
        if (!removedIds.has(edge.parentId) && !removedIds.has(edge.childId)) addEdge(edge.parentId, edge.childId)
      }
      for (const edge of parentLinks) {
        if (hasPath(graph, edge.childId, edge.parentId)) throw invalid('Relasi orang tua membentuk lingkaran.')
        addEdge(edge.parentId, edge.childId)
      }
    }
    if (partnerLinks.length) {
      const pair = (first: string, second: string) => [first, second].sort().join('/')
      const current = await tx.select().from(marriages).where(eq(marriages.familyId, familyId))
      const pairs = new Set(current.map(link => pair(link.partner1Id, link.partner2Id)))
      for (const link of partnerLinks) {
        const key = pair(link.partner1Id, link.partner2Id)
        if (link.partner1Id === link.partner2Id || pairs.has(key)) throw invalid('Relasi pasangan tidak valid atau sudah ada.')
        pairs.add(key)
      }
    }

    const audit: AuditEntry[] = []
    const updatedWithProfile = new Set<string>()
    const photoUploads = new Set<string>()
    const now = new Date()
    const changedBy = { updatedBy: user.id, updatedAt: now }
    const creations = []
    for (const { id, profile } of changes.created) {
      if (profile.photoUrl) photoUploads.add(profile.photoUrl)
      const position = positions.get(id)
      creations.push({
        ...profileValues(profile),
        id, familyId, fullName: profile.fullName, createdBy: user.id, ...changedBy,
        positionX: position?.x, positionY: position?.y
      })
    }
    if (creations.length) {
      const created = await tx.insert(familyMembers).values(creations).returning()
      for (const member of created) {
        audit.push({ action: 'CREATE_MEMBER', tableName: 'family_members', recordId: member.id, newValue: member })
      }
    }
    for (const { id, profile } of changes.updated) {
      const oldValue = members.get(id)!
      if (!Object.keys(profile).length) continue
      if (profile.photoUrl && profile.photoUrl !== oldValue.photoUrl) {
        photoUploads.add(profile.photoUrl)
      }
      const position = positions.get(id)
      const [newValue] = await tx.update(familyMembers).set({
        ...profileValues(profile, oldValue.isAlive), ...changedBy,
        ...(position ? { positionX: position.x, positionY: position.y } : {})
      }).where(and(activeFamilyMembers, eq(familyMembers.id, id))).returning()
      updatedWithProfile.add(id)
      audit.push({ action: 'UPDATE_MEMBER', tableName: 'family_members', recordId: id, oldValue, newValue })
    }
    const moved = changes.positions.filter(position => !updatedWithProfile.has(position.id) && !createdIds.has(position.id))
    if (moved.length) {
      const rows = sql.join(moved.map(({ id, x, y }) => sql`(${id}::uuid, ${x}::int, ${y}::int)`), sql`, `)
      await tx.execute(sql`
        UPDATE ${familyMembers} AS members
        SET position_x = positions.x, position_y = positions.y, updated_at = ${now.toISOString()}::timestamp, updated_by = ${user.id}
        FROM (VALUES ${rows}) AS positions(id, x, y)
        WHERE members.id = positions.id AND members.family_id = ${familyId} AND members.deleted_at IS NULL
          AND (members.position_x, members.position_y) IS DISTINCT FROM (positions.x, positions.y)
      `)
    }
    if (parentLinks.length) {
      await tx.insert(parentChildRelations).values(parentLinks.map(({ type, ...relation }) => ({ familyId, ...relation })))
    }
    if (partnerLinks.length) {
      await tx.insert(marriages).values(partnerLinks.map(({ type, ...relation }) => ({ familyId, ...relation })))
    }
    if (removedIds.size) {
      const ids = [...removedIds]
      await tx.update(familyMembers).set({ deletedAt: now, ...changedBy })
        .where(and(activeFamilyMembers, inArray(familyMembers.id, ids)))
      await tx.delete(parentChildRelations).where(and(eq(parentChildRelations.familyId, familyId),
        or(inArray(parentChildRelations.parentId, ids), inArray(parentChildRelations.childId, ids))))
      await tx.delete(marriages).where(and(eq(marriages.familyId, familyId),
        or(inArray(marriages.partner1Id, ids), inArray(marriages.partner2Id, ids))))
      for (const id of ids) {
        audit.push({ action: 'DELETE_MEMBER', tableName: 'family_members', recordId: id, oldValue: members.get(id) })
      }
    }
    const preferenceScope = and(eq(familyTreeNodePreferences.familyId, familyId), eq(familyTreeNodePreferences.userId, user.id))
    for (const { id, nodeViewMode } of changes.preferences) {
      if (nodeViewMode === null) {
        await tx.delete(familyTreeNodePreferences).where(and(preferenceScope, eq(familyTreeNodePreferences.memberId, id)))
      } else {
        await tx.insert(familyTreeNodePreferences).values({ familyId, userId: user.id, memberId: id, nodeViewMode })
          .onConflictDoUpdate({
            target: [familyTreeNodePreferences.familyId, familyTreeNodePreferences.userId, familyTreeNodePreferences.memberId],
            set: { nodeViewMode, updatedAt: now }
          })
      }
    }

    if (audit.length) {
      const ipAddress = getRequestIP(event, { xForwardedFor: true })?.slice(0, 50)
      const userAgent = getHeader(event, 'user-agent')
      await tx.insert(auditLogs).values(audit.map(entry => ({ familyId, userId: user.id, ipAddress, userAgent, ...entry })))
    }
    const [updated] = await tx.select({ version: families.treeVersion }).from(families)
      .where(eq(families.id, familyId)).for('no key update')
    const version = updated!.version
    const [saved] = await tx.insert(familyTreeSaves)
      .values({ id: changes.requestId, familyId, userId: user.id, fingerprint, version })
      .onConflictDoNothing()
      .returning({ id: familyTreeSaves.id })
    if (!saved) throw conflict()
    for (const url of photoUploads) await promotePhoto(url, discards)
    return { version, discards }
  }, { isolationLevel: 'repeatable read' })

  for (let attempt = 0; ; attempt++) {
    try {
      const result = await save()
      await Promise.all(result.discards.map(discardStagedMedia))
      return { version: result.version }
    } catch (error) {
      const code = postgresCode(error)
      const retryable = code === '40001' || code === '40P01'
      if (retryable && attempt === 0) continue
      if (retryable) throw conflict()
      if (code === '23505' || code === '23514') throw invalid('Perubahan anggota atau relasi sudah ada atau tidak valid.')
      throw error
    }
  }
})
