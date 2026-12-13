// Shared geometry keeps the public canvas aligned with the family editor.
export function buildFamilyTreeLayout(members: any[], relations: any[], marriages: any[], getEffectiveNodeConfig: (id: string) => any, getRelationLabel: (id: string, relations: any[]) => string) {
  // Build helper maps
  const childrenOf: Record<string, string[]> = {}
  const parentsOf: Record<string, string[]> = {}
  const partnerOf: Record<string, string> = {}

  members.forEach((m: any) => {
    childrenOf[m.id] = []
    parentsOf[m.id] = []
  })

  relations.forEach((r: any) => {
    const childArr = childrenOf[r.parentId]
    if (childArr) {
      childArr.push(r.childId)
    }
    const parentArr = parentsOf[r.childId]
    if (parentArr) {
      parentArr.push(r.parentId)
    }
  })

  marriages.forEach((m: any) => {
    partnerOf[m.partner1Id] = m.partner2Id
    partnerOf[m.partner2Id] = m.partner1Id
  })

  const positions: Record<string, { x: number, y: number }> = {}
  const visited = new Set<string>()

  // Load saved positions from database
  members.forEach((m: any) => {
    if (m.positionX !== null && m.positionY !== null && m.positionX !== undefined && m.positionY !== undefined) {
      positions[m.id] = { x: m.positionX, y: m.positionY }
      visited.add(m.id)
    }
  })

  // Layout node and its branch recursively
  const layoutNode = (nodeId: string, x: number, y: number) => {
    if (visited.has(nodeId)) return
    visited.add(nodeId)

    positions[nodeId] = { x, y }

    const partnerId = partnerOf[nodeId]
    if (partnerId && !visited.has(partnerId)) {
      visited.add(partnerId)
      positions[partnerId] = { x: x + 200, y } // Place partner at side

      // Get children from both parents
      const allChildren = new Set<string>()
      childrenOf[nodeId]?.forEach(cid => allChildren.add(cid))
      childrenOf[partnerId]?.forEach(cid => allChildren.add(cid))

      const childList = Array.from(allChildren)
      const totalChildren = childList.length
      const startX = x + 100 - ((totalChildren - 1) * 220) / 2

      childList.forEach((cid, idx) => {
        layoutNode(cid, startX + idx * 220, y + 160) // Place children below parents
      })
    } else if (!partnerId) {
      const children = childrenOf[nodeId] || []
      const startX = x - ((children.length - 1) * 220) / 2
      children.forEach((cid, idx) => {
        layoutNode(cid, startX + idx * 220, y + 160) // Place children below parent
      })
    }
  }

  // Find root nodes (no parents)
  const roots = members.filter((m: any) => {
    const parentArr = parentsOf[m.id]
    return !parentArr || parentArr.length === 0
  })
  const initialNodes = roots.length > 0 ? roots : members

  let rootIdx = 0
  initialNodes.forEach((r: any) => {
    if (!visited.has(r.id)) {
      layoutNode(r.id, 250 + rootIdx * 500, 80)
      rootIdx++
    }
  })

  // Position any leftover unvisited nodes
  members.forEach((m: any) => {
    if (!visited.has(m.id)) {
      layoutNode(m.id, 250 + rootIdx * 240, 80)
      rootIdx++
    }
  })

  const mappedNodes = members.map((m: any) => {
    const pos = positions[m.id] || { x: 250, y: 150 }
    const nodeConfig = getEffectiveNodeConfig(m.id)

    return {
      id: m.id,
      type: 'custom',
      data: {
        ...m,
        nodeViewMode: nodeConfig.nodeViewMode,
        nodeSettings: nodeConfig.settings,
        relationLabel: getRelationLabel(m.id, relations)
      },
      label: m.fullName,
      position: pos
    }
  })

  const mappedEdges: any[] = []

  // Add parent-child relations
  relations.forEach((r: any) => {
    mappedEdges.push({
      id: `rel-${r.id}`,
      source: r.parentId,
      target: r.childId,
      sourceHandle: 'bottom',
      targetHandle: 'top',
      type: 'smoothstep',
      animated: true
    })
  })

  // Add marriage relations
  marriages.forEach((m: any) => {
    const p1Pos = positions[m.partner1Id]
    const p2Pos = positions[m.partner2Id]
    let sourceHandle = 'right-source'
    let targetHandle = 'left-target'

    if (p1Pos && p2Pos) {
      if (p1Pos.x > p2Pos.x) {
        sourceHandle = 'left-source'
        targetHandle = 'right-target'
      } else {
        sourceHandle = 'right-source'
        targetHandle = 'left-target'
      }
    }

    mappedEdges.push({
      id: `marriage-${m.id}`,
      source: m.partner1Id,
      target: m.partner2Id,
      sourceHandle,
      targetHandle,
      type: 'straight',
      style: { stroke: '#10b981', strokeWidth: 3 }
    })
  })

  return { nodes: mappedNodes, edges: mappedEdges }
}
