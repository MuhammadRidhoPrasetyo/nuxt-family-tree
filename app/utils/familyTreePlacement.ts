import type { TreePosition } from './familyTreeDraft'

type NodeSize = { width: number, height: number }
type NodeBounds = TreePosition & NodeSize
type MemberPosition = { id: string, positionX?: number | null, positionY?: number | null }

export type TreePlacement = { direction: 'above' | 'below' | 'beside', anchorIds: string[] }

const nodeGap = 40

function nearestFreeX(position: TreePosition, size: NodeSize, occupied: Iterable<NodeBounds>) {
  const intervals = Array.from(occupied)
    .filter(node => position.y < node.y + node.height + nodeGap && position.y + size.height + nodeGap > node.y)
    .map(node => ({
      first: Math.floor(node.x - size.width - nodeGap) + 1,
      last: Math.ceil(node.x + node.width + nodeGap) - 1
    }))
    .sort((first, second) => first.first - second.first)

  const blocked: typeof intervals = []
  for (const interval of intervals) {
    const previous = blocked.at(-1)
    if (previous && interval.first <= previous.last + 1) {
      previous.last = Math.max(previous.last, interval.last)
    } else {
      blocked.push(interval)
    }
  }
  const overlap = blocked.find(interval => position.x >= interval.first && position.x <= interval.last)
  if (!overlap) return position.x

  const left = overlap.first - 1
  const right = overlap.last + 1
  return position.x - left < right - position.x ? left : right
}

function preferredPosition(placement: TreePlacement | undefined, occupied: Map<string, NodeBounds>, size: NodeSize) {
  const anchors = (placement?.anchorIds ?? []).flatMap((id) => {
    const node = occupied.get(id)
    return node ? [node] : []
  })
  if (!placement || !anchors.length) return { x: 250, y: 80 }

  const left = Math.min(...anchors.map(node => node.x))
  const top = Math.min(...anchors.map(node => node.y))
  const right = Math.max(...anchors.map(node => node.x + node.width))
  const bottom = Math.max(...anchors.map(node => node.y + node.height))
  if (placement.direction === 'beside') return { x: Math.ceil(right + nodeGap), y: Math.round(top) }

  return {
    x: Math.round((left + right - size.width) / 2),
    y: placement.direction === 'above' ? Math.floor(top - nodeGap - size.height) : Math.ceil(bottom + nodeGap)
  }
}

export function placeUnpositionedTreeMembers<Member extends MemberPosition>(
  members: readonly Member[],
  placements: ReadonlyMap<string, TreePlacement>,
  getSize: (member: Member) => NodeSize
) {
  const occupied = new Map<string, NodeBounds>()
  const unpositioned: Member[] = []
  for (const member of members) {
    if (member.positionX == null || member.positionY == null) {
      unpositioned.push(member)
    } else {
      occupied.set(member.id, { x: member.positionX, y: member.positionY, ...getSize(member) })
    }
  }

  const positions = new Map<string, TreePosition>()
  for (const member of unpositioned) {
    const size = getSize(member)
    const preferred = preferredPosition(placements.get(member.id), occupied, size)
    const position = { x: nearestFreeX(preferred, size, occupied.values()), y: preferred.y }
    positions.set(member.id, position)
    occupied.set(member.id, { ...position, ...size })
  }
  return positions
}
