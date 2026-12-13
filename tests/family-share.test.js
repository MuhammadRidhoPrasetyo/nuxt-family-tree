import { describe, test, expect } from 'bun:test'
import { isFamilyShareActive, publicFamilyMember } from '../server/utils/familyShare.ts'
import { buildFamilyTreeLayout } from '../app/utils/familyTreeLayout.ts'

describe('public family sharing', () => {
  test('rejects expiration at the deadline and revoked permanent links', () => {
    expect(isFamilyShareActive({ expiresAt: new Date(1000), revokedAt: null }, 999)).toBe(true)
    expect(isFamilyShareActive({ expiresAt: new Date(1000), revokedAt: null }, 1000)).toBe(false)
    expect(isFamilyShareActive({ expiresAt: null, revokedAt: null }, 1000)).toBe(true)
    expect(isFamilyShareActive({ expiresAt: null, revokedAt: new Date(500) }, 1000)).toBe(false)
  })
  const member = { id: 'a', fullName: 'Nama', nickname: null, gender: 'UNKNOWN', isAlive: true, photoUrl: null, birthDate: new Date(), deathDate: new Date(), positionX: 42, positionY: 84, notesPrivate: 'secret', email: 'private@example.com' }
  test('hides living members by default and strips private fields', () => {
    expect(publicFamilyMember(member)).toBeNull()
    const visible = publicFamilyMember(member, { showLivingPeople: true, showBirthDate: false, showDeathDate: false })
    expect(visible.birthDate).toBeNull()
    expect(visible.deathDate).toBeNull()
    expect(visible).not.toHaveProperty('notesPrivate')
    expect(visible).not.toHaveProperty('email')
  })
  test('retains canvas positions and connects family relations', () => {
    const layout = buildFamilyTreeLayout([member, { ...member, id: 'b' }], [{ id: 'r', parentId: 'a', childId: 'b' }], [], () => ({ settings: {} }), () => '')
    expect(layout.nodes[0].position).toEqual({ x: 42, y: 84 })
    expect(layout.edges[0]).toMatchObject({ source: 'a', target: 'b' })
    expect(buildFamilyTreeLayout([], [], [], () => ({}), () => '').nodes).toEqual([])
  })
})
