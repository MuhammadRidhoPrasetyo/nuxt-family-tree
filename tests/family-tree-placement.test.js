import { expect, test } from 'bun:test'
import { buildFamilyTreeLayout } from '../app/utils/familyTreeLayout.ts'
import { placeUnpositionedTreeMembers } from '../app/utils/familyTreePlacement.ts'

const layout = (members, relations = []) => buildFamilyTreeLayout(members, relations, [], () => ({}), () => '')
const pin = (node) => ({ id: node.id, positionX: node.position.x, positionY: node.position.y })
const size = { width: 288, height: 128 }
const place = (members, placements = []) => placeUnpositionedTreeMembers(members, new Map(placements), () => size)

const overlaps = (first, second) =>
  first.x < second.x + size.width && first.x + size.width > second.x
  && first.y < second.y + size.height && first.y + size.height > second.y

test('placing a third child preserves the previously automatic node coordinates', () => {
  const relations = [
    { id: 'r1', parentId: 'parent', childId: 'first' },
    { id: 'r2', parentId: 'parent', childId: 'second' }
  ]
  const existing = layout([{ id: 'parent' }, { id: 'first' }, { id: 'second' }], relations).nodes
  const placed = place([...existing.map(pin), { id: 'third' }], [
    ['third', { direction: 'below', anchorIds: ['parent'] }]
  ])
  const third = placed.get('third')
  expect(third.y).toBeGreaterThan(existing[0].position.y + size.height)
  expect(existing.every(node => !overlaps(node.position, third))).toBe(true)

  const after = layout(
    [...existing.map(pin), pin({ id: 'third', position: third })],
    [...relations, { id: 'r3', parentId: 'parent', childId: 'third' }]
  ).nodes
  expect(after.slice(0, 3).map(pin)).toEqual(existing.map(pin))
  expect(after[3].position).toEqual(third)
})

test('places two parents above their child and keeps a partner or sibling alongside', () => {
  const positions = place([
    { id: 'existing', positionX: 250, positionY: 80 },
    { id: 'father' }, { id: 'mother' }, { id: 'partner' }, { id: 'sibling' }
  ], [
    ['father', { direction: 'above', anchorIds: ['existing'] }],
    ['mother', { direction: 'above', anchorIds: ['existing'] }],
    ['partner', { direction: 'beside', anchorIds: ['existing'] }],
    ['sibling', { direction: 'beside', anchorIds: ['existing'] }]
  ])
  for (const id of ['father', 'mother']) {
    expect(positions.get(id).y + size.height).toBeLessThan(80)
  }
  for (const id of ['partner', 'sibling']) expect(positions.get(id).y).toBe(80)
  const all = [...positions.values(), { x: 250, y: 80 }]
  all.forEach((point, index) => {
    expect(all.slice(index + 1).every(other => !overlaps(point, other))).toBe(true)
  })
})

test('finds free spots for standalone nodes when the default location is occupied', () => {
  const existing = { id: 'existing', positionX: 250, positionY: 80 }
  const first = place([existing, { id: 'first' }]).get('first')
  const second = place([existing, pin({ id: 'first', position: first }), { id: 'second' }]).get('second')

  expect(overlaps(first, { x: 250, y: 80 })).toBe(false)
  expect(overlaps(second, { x: 250, y: 80 })).toBe(false)
  expect(overlaps(first, second)).toBe(false)
})
