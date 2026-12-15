import { expect, test } from 'bun:test'
import { emptyTreeDraft, recordTreePosition, removeTreeDraftMember, treePositionsToSave } from '../app/utils/familyTreeDraft.ts'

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

test('keeps automatic coordinates across a structural save and honors manual moves', () => {
  const draft = emptyTreeDraft()
  const members = [
    { id: 'automatic', positionX: null, positionY: null },
    { id: 'pinned', positionX: 10, positionY: 20 },
    { id: 'removed', positionX: null, positionY: null }
  ]
  const original = new Map([
    ['automatic', { x: 140, y: 240 }],
    ['pinned', { x: 10, y: 20 }],
    ['removed', { x: 360, y: 240 }],
    ['new', { x: 720, y: 240 }]
  ])

  draft.updated.set('automatic', { fullName: 'Nama Baru' })
  expect(treePositionsToSave(draft, original, members)).toEqual([])

  const newPosition = { x: 800, y: 250 }
  draft.created.set('new', { fullName: 'Anggota Baru' })
  draft.removed.add('removed')
  expect(treePositionsToSave(draft, original, members)).toEqual([
    { id: 'automatic', x: 140, y: 240 },
    { id: 'new', x: 720, y: 240 }
  ])

  recordTreePosition(draft, 'new', newPosition, original.get('new'))
  expect(treePositionsToSave(draft, original, members)).toEqual([
    { id: 'new', ...newPosition },
    { id: 'automatic', x: 140, y: 240 }
  ])
  expect(draft.positions.has('automatic')).toBe(false)
})
