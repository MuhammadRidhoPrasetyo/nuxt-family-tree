import { relationMemberIds, type MemberProfile, type NewRelation, type NodeViewMode } from '#shared/utils/familyTreeEdit'

export type TreePosition = { x: number, y: number }

export type TreeDraft = {
  created: Map<string, MemberProfile>
  updated: Map<string, Partial<MemberProfile>>
  removed: Set<string>
  positions: Map<string, TreePosition>
  relations: Map<string, NewRelation>
  preferences: Map<string, NodeViewMode | null>
}

export function emptyTreeDraft(): TreeDraft {
  return { created: new Map(), updated: new Map(), removed: new Set(), positions: new Map(), relations: new Map(), preferences: new Map() }
}

export function recordTreePosition(draft: TreeDraft, id: string, point: TreePosition, original?: TreePosition) {
  const position = { x: Math.round(point.x), y: Math.round(point.y) }
  if (original && position.x === Math.round(original.x) && position.y === Math.round(original.y)) {
    draft.positions.delete(id)
  } else {
    draft.positions.set(id, position)
  }
}

export function removeTreeDraftMember(draft: TreeDraft, id: string) {
  if (!draft.created.delete(id)) draft.removed.add(id)
  draft.updated.delete(id)
  draft.positions.delete(id)
  draft.preferences.delete(id)
  for (const [key, relation] of draft.relations) {
    if (relationMemberIds(relation).includes(id)) draft.relations.delete(key)
  }
}

export function changedMemberFields(original: MemberProfile, current: MemberProfile): Partial<MemberProfile> {
  return Object.fromEntries(Object.entries(current).filter(([key, value]) => original[key as keyof MemberProfile] !== value))
}
