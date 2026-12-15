import { z } from 'zod'

const emptyOrDate = z.union([z.literal(''), z.iso.date()])
const memberId = z.uuid().transform(id => id.toLowerCase())
const coordinate = z.int().min(-2147483648).max(2147483647)

export const memberProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter.').max(150),
  nickname: z.string().trim().max(100),
  gender: z.enum(['MALE', 'FEMALE', 'UNKNOWN']),
  occupation: z.string().trim().max(100),
  education: z.string().trim().max(100),
  religion: z.string().trim().max(50),
  birthPlace: z.string().trim().max(100),
  birthDate: emptyOrDate,
  isAlive: z.boolean(),
  deathPlace: z.string().trim().max(100),
  deathDate: emptyOrDate,
  phone: z.string().trim().max(30),
  email: z.string().trim().max(150),
  address: z.string().trim(),
  bio: z.string().trim(),
  notesPrivate: z.string().trim(),
  photoUrl: z.string().trim()
})

export const nodeViewModeSchema = z.enum(['CLASSIC_CARD', 'COMPACT_MINIMAL', 'DETAILED_PROFILE', 'MEMORIAL_STYLE'])

const newRelationSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('PARENT_CHILD'),
    parentId: memberId,
    childId: memberId,
    relationType: z.enum(['BIOLOGICAL', 'ADOPTED', 'STEP', 'FOSTER', 'UNKNOWN']),
    parentRole: z.enum(['FATHER', 'MOTHER', 'PARENT', 'GUARDIAN'])
  }),
  z.object({
    type: z.literal('MARRIAGE'),
    partner1Id: memberId,
    partner2Id: memberId,
    status: z.enum(['MARRIED', 'DIVORCED', 'WIDOWED', 'SEPARATED', 'UNKNOWN'])
  })
])

export const treeEditSchema = z.object({
  requestId: memberId,
  version: z.int().nonnegative(),
  created: z.array(z.object({ id: memberId, profile: memberProfileSchema })),
  updated: z.array(z.object({ id: memberId, profile: memberProfileSchema.partial() })),
  removed: z.array(memberId),
  positions: z.array(z.object({ id: memberId, x: coordinate, y: coordinate })),
  relations: z.array(newRelationSchema),
  preferences: z.array(z.object({ id: memberId, nodeViewMode: nodeViewModeSchema.nullable() }))
})

export type MemberProfile = z.infer<typeof memberProfileSchema>
export type NodeViewMode = z.infer<typeof nodeViewModeSchema>
export type TreeEdit = z.infer<typeof treeEditSchema>
export type NewRelation = z.infer<typeof newRelationSchema>

export function relationMemberIds(relation: NewRelation) {
  return relation.type === 'PARENT_CHILD'
    ? [relation.parentId, relation.childId] as const
    : [relation.partner1Id, relation.partner2Id] as const
}
