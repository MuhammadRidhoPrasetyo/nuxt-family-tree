import { eq, and, isNull, getTableColumns } from 'drizzle-orm'
import {
  families,
  familyMembers,
  familyTreeNodePreferences,
  familyTreePreferences,
  familyUserRoles,
  marriages,
  parentChildRelations,
  privacySettings
} from '../../../database/schema'
import { db } from '../../../utils/db'
import { requireCurrentUser } from '../../../utils/session'
import { visibleFamilyMember } from '../../../utils/familyMemberPrivacy'

const treeMemberColumns = {
  id: familyMembers.id,
  fullName: familyMembers.fullName,
  nickname: familyMembers.nickname,
  gender: familyMembers.gender,
  isAlive: familyMembers.isAlive,
  birthDate: familyMembers.birthDate,
  birthPlace: familyMembers.birthPlace,
  deathDate: familyMembers.deathDate,
  deathPlace: familyMembers.deathPlace,
  occupation: familyMembers.occupation,
  education: familyMembers.education,
  address: familyMembers.address,
  bio: familyMembers.bio,
  photoUrl: familyMembers.photoUrl,
  positionX: familyMembers.positionX,
  positionY: familyMembers.positionY
}

type NodeViewMode = 'CLASSIC_CARD' | 'COMPACT_MINIMAL' | 'DETAILED_PROFILE' | 'MEMORIAL_STYLE'

type TreePreferencesResponse = {
  id?: string
  familyId?: string
  userId?: string
  nodeViewMode: NodeViewMode
  showPhotos: boolean
  showBirthDates: boolean
  showNicknames: boolean
  colorByGender: boolean
  createdAt?: Date
  updatedAt?: Date
}

const defaultTreePreferences: TreePreferencesResponse = {
  nodeViewMode: 'CLASSIC_CARD',
  showPhotos: true,
  showBirthDates: true,
  showNicknames: true,
  colorByGender: true
}

const isMissingPreferenceSchemaError = (error: unknown) => {
  const candidate = error as { code?: string, cause?: { code?: string }, message?: string }
  return (
    candidate?.code === '42P01' ||
    candidate?.cause?.code === '42P01' ||
    candidate?.message?.includes('family_tree_preferences') ||
    candidate?.message?.includes('family_tree_node_preferences') ||
    candidate?.message?.includes('node_view_mode')
  )
}

export default defineEventHandler(async (event) => {
  const user = await requireCurrentUser(event)
  const familyId = getRouterParam(event, 'id')
  const treeOnly = getQuery(event).view === 'tree'
  if (treeOnly) setHeader(event, 'cache-control', 'private, no-store')

  if (!familyId) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'Family ID tidak valid.'
    })
  }

  const [context] = await db
    .select({
      family: {
        id: families.id,
        name: families.name,
        slug: families.slug,
        visibility: families.visibility,
        ownerUserId: families.ownerUserId
      },
      role: familyUserRoles.role,
      version: families.treeVersion,
      privacy: privacySettings
    })
    .from(families)
    .leftJoin(familyUserRoles, and(eq(familyUserRoles.familyId, families.id), eq(familyUserRoles.userId, user.id)))
    .leftJoin(privacySettings, eq(privacySettings.familyId, families.id))
    .where(and(
      eq(families.id, familyId),
      isNull(families.deletedAt)
    ))
    .limit(1)

  if (!context) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Not Found',
      message: 'Family tree tidak ditemukan.'
    })
  }

  const { family } = context
  let role = context.role

  if (!role && family.ownerUserId === user.id) {
    await db
      .insert(familyUserRoles)
      .values({
        familyId,
        userId: user.id,
        role: 'OWNER'
      })
      .onConflictDoNothing()

    const [ownerRole] = await db
      .select({ role: familyUserRoles.role })
      .from(familyUserRoles)
      .where(and(
        eq(familyUserRoles.familyId, familyId),
        eq(familyUserRoles.userId, user.id)
      ))
      .limit(1)

    role = ownerRole?.role ?? 'OWNER'
  }

  if (!role) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Forbidden',
      message: 'Anda tidak memiliki akses ke keluarga ini.'
    })
  }

  let privacy = context.privacy ?? undefined

  if (!privacy && !treeOnly) {
    await db
      .insert(privacySettings)
      .values({ familyId })
      .onConflictDoNothing()

    const [newSettings] = await db
      .select()
      .from(privacySettings)
      .where(eq(privacySettings.familyId, familyId))
      .limit(1)

    privacy = newSettings
  }

  if (!privacy && !treeOnly) {
    throw createError({
      statusCode: 500,
      message: 'Gagal memuat pengaturan privasi.'
    })
  }

  let preferences: TreePreferencesResponse = defaultTreePreferences
  let nodePreferences: any[] = []

  try {
    let [storedPreferences] = await db
      .select()
      .from(familyTreePreferences)
      .where(and(
        eq(familyTreePreferences.familyId, familyId),
        eq(familyTreePreferences.userId, user.id)
      ))
      .limit(1)

    if (!storedPreferences && !treeOnly) {
      await db
        .insert(familyTreePreferences)
        .values({ familyId, userId: user.id })
        .onConflictDoNothing()

      const [createdPreferences] = await db
        .select()
        .from(familyTreePreferences)
        .where(and(
          eq(familyTreePreferences.familyId, familyId),
          eq(familyTreePreferences.userId, user.id)
        ))
        .limit(1)

      storedPreferences = createdPreferences
    }

    preferences = storedPreferences || defaultTreePreferences
  } catch (error) {
    if (!isMissingPreferenceSchemaError(error)) {
      throw error
    }
  }

  let members = await db
    .select(treeOnly ? treeMemberColumns : getTableColumns(familyMembers))
    .from(familyMembers)
    .where(
      and(
        eq(familyMembers.familyId, familyId),
        isNull(familyMembers.deletedAt)
      )
    )

  // Enforce privacy settings for VIEWER role
  if (role === 'VIEWER') {
    members = members.map(member => visibleFamilyMember(member, privacy)).filter(member => member !== null)
  }

  const visibleMemberIds = new Set(members.map(m => m.id))

  const relations = (await db
    .select()
    .from(parentChildRelations)
    .where(eq(parentChildRelations.familyId, familyId)))
    .filter(r => visibleMemberIds.has(r.parentId) && visibleMemberIds.has(r.childId))

  const marriageList = (await db
    .select()
    .from(marriages)
    .where(eq(marriages.familyId, familyId)))
    .filter(m => visibleMemberIds.has(m.partner1Id) && visibleMemberIds.has(m.partner2Id))

  try {
    nodePreferences = (await db
      .select()
      .from(familyTreeNodePreferences)
      .where(and(
        eq(familyTreeNodePreferences.familyId, familyId),
        eq(familyTreeNodePreferences.userId, user.id)
      )))
      .filter(preference => visibleMemberIds.has(preference.memberId))
  } catch (error) {
    if (!isMissingPreferenceSchemaError(error)) {
      throw error
    }
  }

  return {
    ...(treeOnly ? { family, role, version: context.version } : {}),
    members,
    relations,
    marriages: marriageList,
    preferences,
    nodePreferences
  }
})
