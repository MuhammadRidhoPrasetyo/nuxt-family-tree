import { expect, test } from 'bun:test'
import { emptyTreeDraft, recordTreePosition, removeTreeDraftMember } from '../app/utils/familyTreeDraft.ts'

test('keeps only the final rounded position and discards movement back to the original position', () => {
  const draft = emptyTreeDraft()
  const original = { x: 40, y: 80 }
  for (let step = 1; step <= 20; step++) {
    recordTreePosition(draft, 'member', { x: 40 + step, y: 80 + step + 0.2 }, original)
  }
  expect([...draft.positions]).toEqual([['member', { x: 60, y: 100 }]])
  recordTreePosition(draft, 'member', { x: 40.3, y: 79.9 }, original)
  expect(draft.positions.size).toBe(0)
})

test('drops draft relations, changes, and positions when a new member is removed', () => {
  const draft = emptyTreeDraft()
  draft.created.set('new', { fullName: 'Anggota Baru' })
  draft.relations.set('relation', { type: 'PARENT_CHILD', childId: 'existing', parentId: 'new' })
  draft.positions.set('new', { x: 20, y: 40 })
  draft.preferences.set('new', 'COMPACT_MINIMAL')
  removeTreeDraftMember(draft, 'new')
  expect(Object.values(draft).every(changes => changes.size === 0)).toBe(true)
  removeTreeDraftMember(draft, 'existing')
  expect([...draft.removed]).toEqual(['existing'])
})
