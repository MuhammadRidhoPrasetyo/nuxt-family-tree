<script setup lang="ts">
import { Background } from '@vue-flow/background'
import { Controls } from '@vue-flow/controls'
import { MiniMap } from '@vue-flow/minimap'
import { VueFlow, Handle, Position } from '@vue-flow/core'
import type { Dimensions, NodeChange, NodeDragEvent } from '@vue-flow/core'
import { memberProfileSchema, relationMemberIds, type MemberProfile, type NewRelation, type NodeViewMode, type TreeEdit } from '#shared/utils/familyTreeEdit'
import { changedMemberFields, emptyTreeDraft, recordTreePosition, removeTreeDraftMember, treePositionsToSave, type TreePosition } from '~/utils/familyTreeDraft'
import { placeUnpositionedTreeMembers, type TreePlacement } from '~/utils/familyTreePlacement'
import FamilyTreeNode from '~/components/family-tree/FamilyTreeNode.vue'

definePageMeta({
  layout: 'dashboard',
  middleware: 'auth'
})

const route = useRoute()
const toast = useToast()

type Family = {
  id: string
  name: string
  slug: string
  visibility: 'PRIVATE' | 'INVITE_ONLY' | 'PUBLIC'
  ownerUserId: string
}

type TreeNodeSettings = {
  showPhotos: boolean
  showBirthDates: boolean
  showNicknames: boolean
  colorByGender: boolean
}
type TreePreferences = TreeNodeSettings & {
  nodeViewMode: NodeViewMode
}
type NodePreference = Partial<TreeNodeSettings> & {
  memberId: string
  nodeViewMode?: NodeViewMode | null
}

const defaultTreePreferences: TreePreferences = {
  nodeViewMode: 'CLASSIC_CARD',
  showPhotos: true,
  showBirthDates: true,
  showNicknames: true,
  colorByGender: true
}

type TreeMember = Partial<MemberProfile> & {
  id: string
  fullName: string
  positionX?: number | null
  positionY?: number | null
}
type ParentLink = Omit<Extract<NewRelation, { type: 'PARENT_CHILD' }>, 'type'> & { id: string }
type PartnerLink = Omit<Extract<NewRelation, { type: 'MARRIAGE' }>, 'type'> & { id: string }
type TreeData = {
  family: Family
  role: 'OWNER' | 'ADMIN' | 'EDITOR' | 'VIEWER'
  version: number
  members: TreeMember[]
  relations: ParentLink[]
  marriages: PartnerLink[]
  preferences: TreePreferences
  nodePreferences: NodePreference[]
}
type DraftPhoto = { file: File, url: string, stagedUrl?: string }

const familyApi = `/api/families/${route.params.id}`
const { data: treeData, error } = await useFetch<TreeData>(`${familyApi}/members`, {
  credentials: 'include',
  query: { view: 'tree' }
})

if (error.value) {
  throw createError({
    statusCode: error.value.statusCode || 404,
    statusMessage: error.value.statusMessage || 'Family not found'
  })
}

const family = computed<Family | undefined>(() => treeData.value?.family)

useSeoMeta({
  title: () => family.value ? `Visualisasi ${family.value.name}` : 'Visualisasi Silsilah'
})

// Visual nodes & edges
const nodes = ref<any[]>([])
const edges = ref<any[]>([])
const selectedNodePreferenceMode = ref<NodeViewMode | 'INHERIT'>('INHERIT')
const exportingTree = ref(false)

const treePreferences = reactive<TreePreferences>({ ...defaultTreePreferences })

const nodePreferenceModeItems = [
  { label: 'Ikuti default tree', value: 'INHERIT' },
  { label: 'Classic Card', value: 'CLASSIC_CARD' },
  { label: 'Compact / Minimal', value: 'COMPACT_MINIMAL' },
  { label: 'Detailed Profile', value: 'DETAILED_PROFILE' },
  { label: 'Memorial Style', value: 'MEMORIAL_STYLE' }
]

const editing = ref(false)
const savingTree = ref(false)
const saveError = ref('')
const treeConflict = ref(false)
const reviewingLatest = ref(false)
const loadingLatest = ref(false)
const pendingSave = shallowRef<TreeEdit>()
const draft = ref(emptyTreeDraft())
const draftPhotos = new Map<string, DraftPhoto>()
const originalPositions = shallowReactive(new Map<string, TreePosition>())
const newMemberPlacements = new Map<string, TreePlacement>()
const nodeDimensions = new Map<string, Dimensions>()
const memberDetails = new Map<string, MemberProfile>()

const canEdit = computed(() => ['OWNER', 'ADMIN', 'EDITOR'].some(role => role === treeData.value?.role))
const canChangeTree = computed(() => canEdit.value && editing.value && !savingTree.value && !pendingSave.value && !treeConflict.value)
const hasChanges = computed(() => Object.values(draft.value).some(changes => changes.size > 0))
const showDraft = computed(() => editing.value && !reviewingLatest.value)

const treeMembers = computed<TreeMember[]>(() => {
  const members = treeData.value?.members ?? []
  if (!showDraft.value) return members
  const { created, updated, removed, positions } = draft.value
  return [
    ...members.filter(member => !removed.has(member.id)).map(member => ({ ...member, ...updated.get(member.id) })),
    ...Array.from(created, ([id, profile]) => ({ id, ...profile }))
  ].map((member) => {
    const point = positions.get(member.id) ?? originalPositions.get(member.id)
    return point ? { ...member, positionX: point.x, positionY: point.y } : member
  })
})

const treeRelations = computed(() => {
  const relations = treeData.value?.relations ?? []
  if (!showDraft.value) return relations
  const { relations: drafted, removed } = draft.value
  return [
    ...relations.filter(link => !removed.has(link.parentId) && !removed.has(link.childId)),
    ...Array.from(drafted, ([id, link]) => ({ ...link, id })).filter(link => link.type === 'PARENT_CHILD')
  ]
})

const treeMarriages = computed(() => {
  const marriages = treeData.value?.marriages ?? []
  if (!showDraft.value) return marriages
  const { relations: drafted, removed } = draft.value
  return [
    ...marriages.filter(link => !removed.has(link.partner1Id) && !removed.has(link.partner2Id)),
    ...Array.from(drafted, ([id, link]) => ({ ...link, id })).filter(link => link.type === 'MARRIAGE')
  ]
})

const nodePreferenceMap = computed(() => {
  const map = new Map(treeData.value?.nodePreferences.map(preference => [preference.memberId, preference]))
  if (showDraft.value) {
    for (const [memberId, mode] of draft.value.preferences) {
      if (mode === null) map.delete(memberId)
      else map.set(memberId, { ...map.get(memberId), memberId, nodeViewMode: mode })
    }
  }
  return map
})

const applyTreePreferencesFromResponse = () => {
  const preferences = treeData.value?.preferences || defaultTreePreferences
  treePreferences.nodeViewMode = preferences.nodeViewMode || defaultTreePreferences.nodeViewMode
  treePreferences.showPhotos = preferences.showPhotos ?? defaultTreePreferences.showPhotos
  treePreferences.showBirthDates = preferences.showBirthDates ?? defaultTreePreferences.showBirthDates
  treePreferences.showNicknames = preferences.showNicknames ?? defaultTreePreferences.showNicknames
  treePreferences.colorByGender = preferences.colorByGender ?? defaultTreePreferences.colorByGender
}

const getEffectiveNodeConfig = (memberId: string) => {
  const nodePreference = nodePreferenceMap.value.get(memberId)
  return {
    nodeViewMode: nodePreference?.nodeViewMode || treePreferences.nodeViewMode,
    settings: {
      showPhotos: nodePreference?.showPhotos ?? treePreferences.showPhotos,
      showBirthDates: nodePreference?.showBirthDates ?? treePreferences.showBirthDates,
      showNicknames: nodePreference?.showNicknames ?? treePreferences.showNicknames,
      colorByGender: nodePreference?.colorByGender ?? treePreferences.colorByGender
    }
  }
}

const getRelationLabel = (memberId: string, relations: any[]) => {
  const relation = relations.find((item: any) => item.childId === memberId)
  if (!relation) return 'Anggota Keluarga'
  if (relation.parentRole === 'FATHER') return 'Ayah'
  if (relation.parentRole === 'MOTHER') return 'Ibu'
  if (relation.parentRole === 'GUARDIAN') return 'Wali'
  return 'Orang Tua'
}

const getNodePlacementSize = (member: TreeMember) => {
  const mode = getEffectiveNodeConfig(member.id).nodeViewMode
  const measured = nodeDimensions.get(member.id)
  const minimumWidth = mode === 'DETAILED_PROFILE' ? 320 : 288
  const compactWidth = mode === 'COMPACT_MINIMAL' && !measured?.width ? member.fullName.length * 14 + 112 : 0
  const minimumHeight = mode === 'MEMORIAL_STYLE' ? 320 : mode === 'DETAILED_PROFILE' ? 272 : 128
  return {
    width: Math.max(minimumWidth, compactWidth, measured?.width ?? 0),
    height: Math.max(minimumHeight, measured?.height ?? 0)
  }
}

const generateTreeLayout = () => {
  if (showDraft.value && treeMembers.value.some(member => member.positionX == null || member.positionY == null)) {
    const placed = placeUnpositionedTreeMembers(treeMembers.value, newMemberPlacements, getNodePlacementSize)
    for (const [id, position] of placed) {
      originalPositions.set(id, position)
    }
  }
  const { nodes: mappedNodes, edges: mappedEdges } = buildFamilyTreeLayout(
    treeMembers.value, treeRelations.value, treeMarriages.value, getEffectiveNodeConfig, getRelationLabel
  )
  nodes.value = mappedNodes
  edges.value = mappedEdges
}

watch(treeData, applyTreePreferencesFromResponse, { immediate: true })
watch(treePreferences, generateTreeLayout)
watch(treeData, generateTreeLayout, { immediate: true })

const isSlideoverOpen = ref(false)
const selectedNodeId = ref<string | null>(null)
const loadingMember = ref(false)
const memberLoadError = ref('')
let memberController: AbortController | undefined
let memberOpenRequest = 0
const formPhoto = shallowRef<DraftPhoto>()
const fileInputRef = ref<HTMLInputElement | null>(null)

const tabs = [
  { label: 'Dasar', slot: 'basic' },
  { label: 'Lahir & Wafat', slot: 'life' },
  { label: 'Kontak', slot: 'contact' },
  { label: 'Lainnya', slot: 'extra' }
]

const emptyProfile: MemberProfile = {
  fullName: '', nickname: '', gender: 'UNKNOWN', occupation: '', education: '', religion: '',
  birthPlace: '', birthDate: '', isAlive: true, deathPlace: '', deathDate: '', phone: '',
  email: '', address: '', bio: '', notesPrivate: '', photoUrl: ''
}
const memberForm = reactive({ ...emptyProfile })
const originalForm = shallowRef<MemberProfile>(emptyProfile)
const formHasChanges = computed(() => canChangeTree.value && isSlideoverOpen.value
  && !loadingMember.value && !memberLoadError.value
  && Object.keys(changedMemberFields(originalForm.value, memberForm)).length > 0)
const memberPhotoPreview = computed(() => memberForm.photoUrl)
const memberPhotoLink = computed({
  get: () => memberForm.photoUrl.startsWith('blob:') ? '' : memberForm.photoUrl,
  set: (url: string) => { memberForm.photoUrl = url }
})
const genderItems = [
  { label: 'Laki-laki', value: 'MALE' },
  { label: 'Perempuan', value: 'FEMALE' },
  { label: 'Tidak Diketahui', value: 'UNKNOWN' }
]

type LoadedMember = { [Key in keyof MemberProfile]?: MemberProfile[Key] | null }

const normalizeProfile = (member: LoadedMember): MemberProfile => {
  const values = Object.fromEntries(Object.keys(emptyProfile)
    .filter(key => member[key as keyof MemberProfile] != null)
    .map(key => [key, member[key as keyof MemberProfile]]))
  return {
    ...emptyProfile,
    ...values,
    birthDate: member.birthDate?.slice(0, 10) ?? '',
    deathDate: member.deathDate?.slice(0, 10) ?? ''
  }
}

const clearFormPhoto = () => {
  if (formPhoto.value) URL.revokeObjectURL(formPhoto.value.url)
  formPhoto.value = undefined
}

const resetForm = () => {
  memberOpenRequest++
  memberController?.abort()
  loadingMember.value = false
  memberLoadError.value = ''
  clearFormPhoto()
  selectedNodeId.value = null
  originalForm.value = emptyProfile
  Object.assign(memberForm, emptyProfile)
}

const setMemberPanelOpen = (open: boolean) => {
  if (!open && formHasChanges.value && !confirm('Tutup formulir tanpa menerapkan perubahan ke draf?')) return
  isSlideoverOpen.value = open
  if (!open) resetForm()
}

const openCreateMode = () => {
  if (!canChangeTree.value) return
  resetForm()
  isSlideoverOpen.value = true
}

const openMemberForm = (id: string, profile: MemberProfile) => {
  originalForm.value = profile
  Object.assign(memberForm, profile)
  selectedNodePreferenceMode.value = nodePreferenceMap.value.get(id)?.nodeViewMode ?? 'INHERIT'
}

const onNodeClick = async ({ node }: { node: { id: string } }) => {
  if (savingTree.value) return
  resetForm()
  selectedNodeId.value = node.id
  isSlideoverOpen.value = true
  const created = showDraft.value ? draft.value.created.get(node.id) : undefined
  const cached = showDraft.value ? memberDetails.get(node.id) : undefined
  if (created || cached) {
    openMemberForm(node.id, created ?? { ...cached!, ...draft.value.updated.get(node.id) })
    return
  }

  loadingMember.value = true
  const request = ++memberOpenRequest
  const controller = new AbortController()
  memberController = controller
  try {
    const { member } = await $fetch<{ member: LoadedMember }>(`${familyApi}/members/${node.id}`, {
      signal: controller.signal,
      retry: 0
    })
    if (request !== memberOpenRequest) return
    const profile = normalizeProfile(member)
    if (showDraft.value) memberDetails.set(node.id, profile)
    openMemberForm(node.id, showDraft.value ? { ...profile, ...draft.value.updated.get(node.id) } : profile)
  } catch (err: any) {
    if (request === memberOpenRequest) memberLoadError.value = err.data?.message || 'Detail anggota gagal dimuat.'
  } finally {
    if (request === memberOpenRequest) loadingMember.value = false
  }
}

watch(isSlideoverOpen, open => {
  if (!open) {
    memberOpenRequest++
    memberController?.abort()
  }
}, { flush: 'sync' })

const addDraftMember = (profile: MemberProfile, placement?: TreePlacement) => {
  const id = crypto.randomUUID()
  draft.value.created.set(id, profile)
  if (placement) newMemberPlacements.set(id, placement)
  return id
}

const applyNodePreference = (mode: NodeViewMode | null) => {
  const id = selectedNodeId.value
  if (!canChangeTree.value || !id) return
  const original = treeData.value?.nodePreferences.find(preference => preference.memberId === id)
  if ((mode === null && !original) || (mode !== null && original?.nodeViewMode === mode)) {
    draft.value.preferences.delete(id)
  } else {
    draft.value.preferences.set(id, mode)
  }
  selectedNodePreferenceMode.value = mode ?? 'INHERIT'
  generateTreeLayout()
}

const onNodeDragStop = ({ nodes: moved }: NodeDragEvent) => {
  if (!canChangeTree.value) return
  for (const node of moved) {
    recordTreePosition(draft.value, node.id, node.position, originalPositions.get(node.id))
  }
}

const onNodesChange = (changes: NodeChange[]) => {
  for (const change of changes) {
    if (change.type === 'dimensions' && change.dimensions) {
      nodeDimensions.set(change.id, change.dimensions)
    }
    if (canChangeTree.value && change.type === 'position' && !change.dragging && change.position) {
      recordTreePosition(draft.value, change.id, change.position, originalPositions.get(change.id))
    }
  }
}

const handleFileUpload = (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || !canChangeTree.value) return
  if (file.size > 2 * 1024 * 1024) {
    toast.add({ title: 'Maksimal ukuran foto adalah 2 MB.', color: 'warning' })
    return
  }
  clearFormPhoto()
  formPhoto.value = { file, url: URL.createObjectURL(file) }
  memberForm.photoUrl = formPhoto.value.url
}

const clearDraftPhoto = (id: string) => {
  const photo = draftPhotos.get(id)
  if (photo) URL.revokeObjectURL(photo.url)
  draftPhotos.delete(id)
}

const applyMember = () => {
  if (!canChangeTree.value || loadingMember.value || memberLoadError.value) return
  const parsed = memberProfileSchema.safeParse({
    ...memberForm,
    ...(memberForm.isAlive ? { deathDate: '', deathPlace: '' } : {})
  })
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    toast.add({ title: 'Periksa data anggota', description: issue?.path[0] === 'fullName'
      ? 'Nama lengkap harus berisi 2 sampai 150 karakter.'
      : 'Periksa panjang isian dan format tanggal.', color: 'warning' })
    return
  }
  const profile = parsed.data
  let id = selectedNodeId.value
  if (id && !draft.value.created.has(id)) {
    const original = memberDetails.get(id)
    if (!original) return
    const patch = changedMemberFields(original, profile)
    if (Object.keys(patch).length) draft.value.updated.set(id, patch)
    else draft.value.updated.delete(id)
  } else if (id) {
    draft.value.created.set(id, profile)
  } else {
    id = addDraftMember(profile)
  }
  if (formPhoto.value?.url === profile.photoUrl) {
    clearDraftPhoto(id)
    draftPhotos.set(id, formPhoto.value)
    formPhoto.value = undefined
  } else if (draftPhotos.get(id)?.url !== profile.photoUrl) {
    clearDraftPhoto(id)
  }
  generateTreeLayout()
  isSlideoverOpen.value = false
  resetForm()
}

const deleteMember = () => {
  const id = selectedNodeId.value
  if (!canChangeTree.value || !id) return
  if (!confirm('Hapus anggota ini beserta relasinya dari draf?')) return
  removeTreeDraftMember(draft.value, id)
  clearDraftPhoto(id)
  originalPositions.delete(id)
  newMemberPlacements.delete(id)
  generateTreeLayout()
  isSlideoverOpen.value = false
  resetForm()
}

const captureOriginalPositions = () => {
  const movedNewNodes = [...draft.value.created.keys()]
    .filter(id => draft.value.positions.has(id))
    .map(id => ({ id, position: originalPositions.get(id) }))
  originalPositions.clear()
  for (const node of nodes.value) originalPositions.set(node.id, { ...node.position })
  for (const { id, position } of movedNewNodes) {
    if (position) originalPositions.set(id, position)
  }
}

const startEditing = () => {
  if (!canEdit.value || savingTree.value) return
  captureOriginalPositions()
  editing.value = true
}

const clearDraft = () => {
  for (const id of draftPhotos.keys()) clearDraftPhoto(id)
  memberDetails.clear()
  originalPositions.clear()
  newMemberPlacements.clear()
  draft.value = emptyTreeDraft()
  pendingSave.value = undefined
  treeConflict.value = false
  reviewingLatest.value = false
  saveError.value = ''
}

const finishEditing = () => {
  editing.value = false
  clearDraft()
  generateTreeLayout()
}

const cancelEditing = () => {
  if (savingTree.value || pendingSave.value) return
  if (hasChanges.value && !confirm('Batalkan semua perubahan dalam draf ini?')) return
  finishEditing()
}

const reviewLatest = async () => {
  loadingLatest.value = true
  try {
    const latest = await $fetch<TreeData>(`${familyApi}/members`, { query: { view: 'tree' }, retry: 0 })
    reviewingLatest.value = true
    memberDetails.clear()
    treeData.value = latest
    saveError.value = ''
  } catch (err: any) {
    saveError.value = err.data?.message || 'Pohon terbaru gagal dimuat. Coba lagi.'
  } finally {
    loadingLatest.value = false
  }
}

const reapplyDraft = () => {
  if (!treeData.value || !canEdit.value) return
  const existing = new Set(treeData.value.members.map(member => member.id))
  const available = (id: string) => existing.has(id) || draft.value.created.has(id)
  const unavailable = [...new Set([...draft.value.updated.keys(), ...draft.value.positions.keys(), ...draft.value.preferences.keys()])]
    .filter(id => !available(id))
  const missingRelations = [...draft.value.relations].filter(([, link]) => !relationMemberIds(link).every(available))
  if (unavailable.length || missingRelations.length) {
    if (!confirm('Beberapa anggota atau relasi dalam draf sudah tidak tersedia. Lanjutkan dengan perubahan yang masih bisa diterapkan?')) return
  }
  for (const id of unavailable) {
    draft.value.updated.delete(id)
    draft.value.positions.delete(id)
    draft.value.preferences.delete(id)
    clearDraftPhoto(id)
  }
  for (const [key] of missingRelations) draft.value.relations.delete(key)
  for (const id of draft.value.removed) {
    if (!existing.has(id)) draft.value.removed.delete(id)
  }
  captureOriginalPositions()
  for (const [id, position] of draft.value.positions) {
    recordTreePosition(draft.value, id, position, originalPositions.get(id))
  }
  reviewingLatest.value = false
  treeConflict.value = false
  generateTreeLayout()
}

const uploadDraftPhoto = async (photo: DraftPhoto) => {
  if (photo.stagedUrl) return photo.stagedUrl
  const body = new FormData()
  body.append('file', photo.file)
  const result = await $fetch<{ url: string }>(`${familyApi}/members/upload`, { method: 'POST', body, retry: 0 })
  photo.stagedUrl = result.url
  return result.url
}

const buildSave = async (version: number): Promise<TreeEdit> => {
  const { created, updated, removed, relations, preferences } = draft.value
  const uploaded = new Map<string, string>()
  for (const [id, photo] of draftPhotos) uploaded.set(id, await uploadDraftPhoto(photo))
  const withPhoto = <Profile extends Partial<MemberProfile>>(id: string, profile: Profile) => {
    const photoUrl = uploaded.get(id)
    return photoUrl ? { ...profile, photoUrl } : { ...profile }
  }
  return {
    requestId: crypto.randomUUID(),
    version,
    created: Array.from(created, ([id, profile]) => ({ id, profile: withPhoto(id, profile) })),
    updated: Array.from(updated, ([id, profile]) => ({ id, profile: withPhoto(id, profile) })),
    removed: [...removed],
    positions: treePositionsToSave(draft.value, originalPositions, treeData.value?.members ?? []),
    relations: [...relations.values()],
    preferences: Array.from(preferences, ([id, nodeViewMode]) => ({ id, nodeViewMode }))
  }
}

const saveTree = async () => {
  if (!treeData.value || !canEdit.value || !editing.value || !hasChanges.value || savingTree.value || treeConflict.value) return
  savingTree.value = true
  saveError.value = ''
  try {
    pendingSave.value ??= await buildSave(treeData.value.version)
    const sent = pendingSave.value
    const { version } = await $fetch<{ version: number }>(`${familyApi}/tree`, { method: 'PATCH', body: sent, retry: 0 })
    const savedPhotos = new Map([...sent.created, ...sent.updated]
      .filter(({ profile }) => profile.photoUrl !== undefined).map(({ id, profile }) => [id, profile.photoUrl]))
    const storedMembers = new Map(treeData.value.members.map(member => [member.id, member]))
    const savedPositions = new Map(sent.positions.map(position => [position.id, position]))
    treeData.value = {
      ...treeData.value,
      version,
      members: treeMembers.value.map((member) => {
        const stored = storedMembers.get(member.id)
        const saved = savedPositions.get(member.id)
        return {
          ...member,
          photoUrl: savedPhotos.has(member.id) ? savedPhotos.get(member.id) : member.photoUrl,
          positionX: saved?.x ?? stored?.positionX ?? null,
          positionY: saved?.y ?? stored?.positionY ?? null
        }
      }),
      relations: treeRelations.value,
      marriages: treeMarriages.value,
      nodePreferences: [...nodePreferenceMap.value.values()]
    }
    finishEditing()
    toast.add({ title: 'Perubahan pohon tersimpan.', color: 'success' })
    const latest = await $fetch<TreeData>(`${familyApi}/members`, { query: { view: 'tree' }, retry: 0 }).catch(() => undefined)
    if (latest) treeData.value = latest
  } catch (err: any) {
    const status = err.statusCode ?? err.status
    if (status === 409) {
      pendingSave.value = undefined
      treeConflict.value = true
      saveError.value = 'Pohon sudah berubah. Tinjau versi terbaru sebelum menerapkan draf kembali.'
    } else if (status >= 400 && status < 500 && status !== 408 && status !== 429) {
      pendingSave.value = undefined
      if (status === 400) {
        for (const photo of draftPhotos.values()) photo.stagedUrl = undefined
      }
      saveError.value = err.data?.message || 'Perubahan gagal disimpan. Periksa draf lalu coba lagi.'
    } else {
      saveError.value = pendingSave.value
        ? 'Status simpan belum diketahui. Tekan Coba Simpan Lagi.'
        : 'Foto gagal diunggah. Coba simpan kembali.'
    }
  } finally {
    savingTree.value = false
  }
}

const confirmLeave = (event: BeforeUnloadEvent) => {
  if (!hasChanges.value && !formHasChanges.value) return
  event.preventDefault()
  event.returnValue = ''
}

onBeforeRouteLeave(() => (!hasChanges.value && !formHasChanges.value) || confirm('Tinggalkan halaman dengan perubahan yang belum tersimpan?'))
onMounted(() => window.addEventListener('beforeunload', confirmLeave))
onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', confirmLeave)
  resetForm()
  clearDraft()
})

const getExportNodeSize = (node: any) => {
  const mode = node.data?.nodeViewMode as NodeViewMode
  if (mode === 'COMPACT_MINIMAL') return { width: 224, height: 56 }
  if (mode === 'DETAILED_PROFILE') return { width: 320, height: 260 }
  if (mode === 'MEMORIAL_STYLE') return { width: 288, height: 270 }
  return { width: 288, height: 112 }
}

const getExportNodeAccent = (member: any, settings: TreeNodeSettings) => {
  if (!settings.colorByGender) return '#065f46'
  if (member.gender === 'MALE') return '#3b82f6'
  if (member.gender === 'FEMALE') return '#ec4899'
  return '#a1a1aa'
}

const drawRoundedRect = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) => {
  const r = Math.min(radius, width / 2, height / 2)
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + width, y, x + width, y + height, r)
  ctx.arcTo(x + width, y + height, x, y + height, r)
  ctx.arcTo(x, y + height, x, y, r)
  ctx.arcTo(x, y, x + width, y, r)
  ctx.closePath()
}

const truncateCanvasText = (ctx: CanvasRenderingContext2D, text: string, maxWidth: number) => {
  if (ctx.measureText(text).width <= maxWidth) return text
  let value = text
  while (value.length > 1 && ctx.measureText(`${value}...`).width > maxWidth) {
    value = value.slice(0, -1)
  }
  return `${value}...`
}

const formatExportYear = (dateValue?: string | Date | null) => {
  if (!dateValue) return ''
  const date = new Date(dateValue)
  if (Number.isNaN(date.getTime())) return ''
  return String(date.getFullYear())
}

const getExportLifespan = (member: any) => {
  const birthYear = formatExportYear(member.birthDate)
  const deathYear = member.isAlive === false ? formatExportYear(member.deathDate) : 'Present'
  if (birthYear && deathYear) return `${birthYear} - ${deathYear}`
  if (birthYear) return `${birthYear} - ${member.isAlive === false ? '' : 'Present'}`
  if (member.isAlive === false && deathYear) return `Wafat ${deathYear}`
  return 'Tanggal belum tersedia'
}

const drawExportAvatar = (
  ctx: CanvasRenderingContext2D,
  member: any,
  x: number,
  y: number,
  size: number,
  accent: string
) => {
  ctx.save()
  ctx.fillStyle = '#f4f4f5'
  ctx.strokeStyle = accent
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()

  const initials = String(member.fullName || '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part: string) => part[0]?.toUpperCase())
    .join('') || '?'
  ctx.fillStyle = '#52525b'
  ctx.font = `700 ${Math.max(12, Math.floor(size * 0.32))}px Inter, Arial, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(initials, x + size / 2, y + size / 2)
  ctx.restore()
}

const drawExportNode = (ctx: CanvasRenderingContext2D, node: any, offsetX: number, offsetY: number) => {
  const { width, height } = getExportNodeSize(node)
  const x = node.position.x + offsetX
  const y = node.position.y + offsetY
  const member = node.data || {}
  const settings = member.nodeSettings || defaultTreePreferences
  const accent = getExportNodeAccent(member, settings)
  const mode = member.nodeViewMode as NodeViewMode

  ctx.save()
  ctx.shadowColor = 'rgba(15, 23, 42, 0.14)'
  ctx.shadowBlur = 18
  ctx.shadowOffsetY = 8
  drawRoundedRect(ctx, x, y, width, height, mode === 'COMPACT_MINIMAL' ? 28 : 10)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.strokeStyle = '#e4e4e7'
  ctx.lineWidth = 1
  ctx.stroke()

  if (mode === 'DETAILED_PROFILE') {
    ctx.fillStyle = '#064e3b'
    drawRoundedRect(ctx, x, y, width, 66, 10)
    ctx.fill()
    if (settings.showPhotos) drawExportAvatar(ctx, member, x + 24, y + 36, 64, accent)
    ctx.fillStyle = '#0f172a'
    ctx.font = '700 17px Inter, Arial, sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText(truncateCanvasText(ctx, member.fullName || 'Tanpa Nama', width - 48), x + 24, y + 128)
    ctx.fillStyle = '#71717a'
    ctx.font = '12px Inter, Arial, sans-serif'
    ctx.fillText(truncateCanvasText(ctx, member.birthPlace || getExportLifespan(member), width - 48), x + 24, y + 150)
    ctx.strokeStyle = '#e4e4e7'
    ctx.beginPath()
    ctx.moveTo(x + 24, y + 172)
    ctx.lineTo(x + width - 24, y + 172)
    ctx.stroke()
    ctx.fillStyle = '#52525b'
    ctx.fillText(truncateCanvasText(ctx, member.occupation || 'Pekerjaan belum diisi', width - 48), x + 24, y + 200)
    ctx.fillText(truncateCanvasText(ctx, member.education || 'Pendidikan belum diisi', width - 48), x + 24, y + 224)
    ctx.fillText(truncateCanvasText(ctx, member.address || member.birthPlace || 'Lokasi belum tersedia', width - 48), x + 24, y + 248)
  } else if (mode === 'MEMORIAL_STYLE') {
    ctx.fillStyle = '#f8fafc'
    drawRoundedRect(ctx, x + 14, y + 14, width - 28, height - 28, 4)
    ctx.fill()
    if (settings.showPhotos) drawExportAvatar(ctx, member, x + width / 2 - 36, y + 32, 72, accent)
    ctx.fillStyle = '#3f3f46'
    ctx.font = 'italic 22px Georgia, serif'
    ctx.textAlign = 'center'
    ctx.fillText(truncateCanvasText(ctx, member.fullName || 'Tanpa Nama', width - 42), x + width / 2, y + 132)
    ctx.fillStyle = '#71717a'
    ctx.font = '700 11px Inter, Arial, sans-serif'
    if (settings.showBirthDates) ctx.fillText(getExportLifespan(member).toUpperCase(), x + width / 2, y + 158)
    ctx.strokeStyle = '#d4d4d8'
    ctx.beginPath()
    ctx.moveTo(x + width / 2 - 30, y + 178)
    ctx.lineTo(x + width / 2 + 30, y + 178)
    ctx.stroke()
    ctx.font = 'italic 12px Georgia, serif'
    ctx.fillText(truncateCanvasText(ctx, member.bio || 'A life that touches others goes on forever.', width - 48), x + width / 2, y + 210)
  } else if (mode === 'COMPACT_MINIMAL') {
    if (settings.showPhotos) drawExportAvatar(ctx, member, x + 8, y + 8, 40, accent)
    ctx.fillStyle = '#0f172a'
    ctx.font = '700 14px Inter, Arial, sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText(truncateCanvasText(ctx, member.fullName || 'Tanpa Nama', width - 82), x + 58, y + 24)
    ctx.fillStyle = '#71717a'
    ctx.font = '10px Inter, Arial, sans-serif'
    if (settings.showBirthDates) ctx.fillText(truncateCanvasText(ctx, getExportLifespan(member), width - 82), x + 58, y + 40)
    ctx.fillStyle = accent
    ctx.beginPath()
    ctx.arc(x + width - 20, y + height / 2, 5, 0, Math.PI * 2)
    ctx.fill()
  } else {
    ctx.fillStyle = accent
    drawRoundedRect(ctx, x, y, width, 4, 2)
    ctx.fill()
    if (settings.showPhotos) drawExportAvatar(ctx, member, x + 18, y + 22, 56, accent)
    ctx.fillStyle = '#0f172a'
    ctx.font = '700 16px Inter, Arial, sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText(truncateCanvasText(ctx, member.fullName || 'Tanpa Nama', width - 96), x + 88, y + 42)
    ctx.fillStyle = '#71717a'
    ctx.font = '12px Inter, Arial, sans-serif'
    if (settings.showNicknames && member.nickname) ctx.fillText(truncateCanvasText(ctx, member.nickname, width - 96), x + 88, y + 61)
    if (settings.showBirthDates) ctx.fillText(truncateCanvasText(ctx, getExportLifespan(member), width - 96), x + 88, y + 80)
    ctx.fillStyle = '#f8fafc'
    ctx.fillRect(x, y + height - 32, width, 32)
    ctx.fillStyle = '#71717a'
    ctx.font = '700 11px Inter, Arial, sans-serif'
    ctx.fillText(truncateCanvasText(ctx, member.relationLabel || 'Anggota Keluarga', width - 32).toUpperCase(), x + 16, y + height - 12)
  }

  ctx.restore()
}

const getNodeCenter = (node: any, offsetX: number, offsetY: number, handle: 'top' | 'bottom' | 'left' | 'right') => {
  const { width, height } = getExportNodeSize(node)
  const x = node.position.x + offsetX
  const y = node.position.y + offsetY
  if (handle === 'top') return { x: x + width / 2, y }
  if (handle === 'bottom') return { x: x + width / 2, y: y + height }
  if (handle === 'left') return { x, y: y + height / 2 }
  return { x: x + width, y: y + height / 2 }
}

const drawExportEdge = (ctx: CanvasRenderingContext2D, edge: any, nodeMap: Map<string, any>, offsetX: number, offsetY: number) => {
  const source = nodeMap.get(edge.source)
  const target = nodeMap.get(edge.target)
  if (!source || !target) return

  const isMarriage = edge.id?.startsWith('marriage-')
  const sourceHandle = edge.sourceHandle?.includes('left') ? 'left' : edge.sourceHandle?.includes('right') ? 'right' : 'bottom'
  const targetHandle = edge.targetHandle?.includes('left') ? 'left' : edge.targetHandle?.includes('right') ? 'right' : 'top'
  const start = getNodeCenter(source, offsetX, offsetY, sourceHandle)
  const end = getNodeCenter(target, offsetX, offsetY, targetHandle)

  ctx.save()
  ctx.strokeStyle = isMarriage ? '#10b981' : '#94a3b8'
  ctx.lineWidth = isMarriage ? 3 : 2
  ctx.beginPath()
  ctx.moveTo(start.x, start.y)
  if (isMarriage) {
    ctx.lineTo(end.x, end.y)
  } else {
    const midY = start.y + Math.max(48, (end.y - start.y) / 2)
    ctx.bezierCurveTo(start.x, midY, end.x, midY, end.x, end.y)
  }
  ctx.stroke()
  ctx.restore()
}

const exportTreeAsPng = async () => {
  if (!import.meta.client || exportingTree.value) return
  if (!nodes.value.length) {
    toast.add({ title: 'Tree masih kosong', description: 'Tambahkan anggota terlebih dahulu sebelum export.', color: 'warning' })
    return
  }

  exportingTree.value = true
  try {
    const padding = 120
    const bounds = nodes.value.reduce((acc, node) => {
      const size = getExportNodeSize(node)
      return {
        minX: Math.min(acc.minX, node.position.x),
        minY: Math.min(acc.minY, node.position.y),
        maxX: Math.max(acc.maxX, node.position.x + size.width),
        maxY: Math.max(acc.maxY, node.position.y + size.height)
      }
    }, { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity })

    const exportWidth = Math.max(800, Math.ceil(bounds.maxX - bounds.minX + padding * 2))
    const exportHeight = Math.max(600, Math.ceil(bounds.maxY - bounds.minY + padding * 2))
    const maxCanvasSide = 14000
    const scale = Math.min(2, maxCanvasSide / exportWidth, maxCanvasSide / exportHeight)
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(exportWidth * scale)
    canvas.height = Math.ceil(exportHeight * scale)

    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas tidak tersedia.')

    ctx.scale(scale, scale)
    ctx.fillStyle = '#f8fafc'
    ctx.fillRect(0, 0, exportWidth, exportHeight)
    ctx.fillStyle = 'rgba(15, 23, 42, 0.05)'
    for (let x = 0; x < exportWidth; x += 24) {
      for (let y = 0; y < exportHeight; y += 24) {
        ctx.fillRect(x, y, 2, 2)
      }
    }

    ctx.fillStyle = '#0f172a'
    ctx.font = '700 26px Inter, Arial, sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText(family.value?.name || 'Family Tree', 36, 52)
    ctx.fillStyle = '#64748b'
    ctx.font = '13px Inter, Arial, sans-serif'
    ctx.fillText(`Exported from Keluarga Kita • ${new Date().toLocaleDateString('id-ID')}`, 36, 76)

    const offsetX = padding - bounds.minX
    const offsetY = padding - bounds.minY + 24
    const nodeMap = new Map(nodes.value.map(node => [node.id, node]))
    edges.value.forEach(edge => drawExportEdge(ctx, edge, nodeMap, offsetX, offsetY))
    nodes.value.forEach(node => drawExportNode(ctx, node, offsetX, offsetY))

    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png', 1))
    if (!blob) throw new Error('Gagal membuat file PNG.')

    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    const safeName = (family.value?.slug || family.value?.name || 'family-tree')
      .toString()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
    link.href = url
    link.download = `${safeName || 'family-tree'}-${new Date().toISOString().slice(0, 10)}.png`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)

    toast.add({ title: 'Export PNG berhasil', description: 'Seluruh tree tersimpan ke file PNG.', color: 'success' })
  } catch (err: any) {
    toast.add({
      title: 'Gagal export PNG',
      description: err?.message || 'Terjadi kesalahan saat membuat export.',
      color: 'error'
    })
  } finally {
    exportingTree.value = false
  }
}

// Audit Logs
const isAuditLogModalOpen = ref(false)
const loadingAuditLogs = ref(false)
const auditLogsError = ref(false)
const auditLogsList = ref<any[]>([])

const openAuditLogModal = async () => {
  isAuditLogModalOpen.value = true
  await fetchAuditLogs()
}

const fetchAuditLogs = async () => {
  loadingAuditLogs.value = true
  auditLogsError.value = false
  try {
    const res = await $fetch<{ logs: any[] }>(`/api/families/${route.params.id}/audit-logs`, {
      credentials: 'include'
    })
    auditLogsList.value = res.logs
  } catch {
    auditLogsError.value = true
  } finally {
    loadingAuditLogs.value = false
  }
}

const formatLogMessage = (log: any) => {
  const userName = log.user?.name || 'Seseorang'
  const action = log.action
  const targetName = log.newValue?.fullName || log.oldValue?.fullName || 'anggota keluarga'

  switch (action) {
    case 'CREATE_MEMBER':
      return `${userName} menambahkan anggota baru "${targetName}"`
    case 'UPDATE_MEMBER':
      return `${userName} memperbarui informasi "${targetName}"`
    case 'DELETE_MEMBER':
      return `${userName} menghapus anggota "${targetName}"`
    default:
      return `${userName} melakukan aksi ${action} pada ${targetName}`
  }
}

// Invitations (Kolaborasi)
const currentUser = useCurrentUser()
const isOwnerOrAdmin = computed(() => {
  if (!family.value || !currentUser.value) return false
  return family.value.ownerUserId === currentUser.value.id
})

const isInvitationModalOpen = ref(false)
const searchEmail = ref('')
const searchingEmail = ref(false)
const searchResultUser = ref<any>(null)
const searchError = ref('')
const invitationRole = ref<'EDITOR' | 'VIEWER'>('VIEWER')
const sendingInvitation = ref(false)
const loadingCollaborators = ref(false)

const collaborators = ref<{ active: any[], pending: any[] }>({
  active: [],
  pending: []
})

const openInvitationModal = async () => {
  isInvitationModalOpen.value = true
  searchEmail.value = ''
  searchResultUser.value = null
  searchError.value = ''
  invitationRole.value = 'VIEWER'
  await fetchCollaborators()
}

const fetchCollaborators = async () => {
  loadingCollaborators.value = true
  try {
    const res = await $fetch<any>(`/api/families/${route.params.id}/collaborators`)
    collaborators.value = {
      active: res.active || [],
      pending: res.pending || []
    }
  } catch (err: any) {
    toast.add({ title: 'Gagal mengambil daftar kolaborator', description: err.message, color: 'error' })
  } finally {
    loadingCollaborators.value = false
  }
}

const handleSearchUser = async () => {
  if (!searchEmail.value.trim()) return
  searchingEmail.value = true
  searchError.value = ''
  searchResultUser.value = null
  try {
    const res = await $fetch<{ user: any }>(`/api/users/search`, {
      query: { email: searchEmail.value.trim() }
    })
    if (res.user) {
      searchResultUser.value = res.user
    } else {
      searchError.value = 'User tidak ditemukan.'
    }
  } catch (err: any) {
    searchError.value = err.message || 'Terjadi kesalahan.'
  } finally {
    searchingEmail.value = false
  }
}

const sendInvitation = async () => {
  if (!searchResultUser.value) return
  sendingInvitation.value = true
  try {
    await $fetch(`/api/families/${route.params.id}/collaborators`, {
      method: 'POST',
      body: {
        email: searchResultUser.value.email,
        role: invitationRole.value
      }
    })
    toast.add({ title: 'Undangan berhasil dikirim', color: 'success' })
    searchEmail.value = ''
    searchResultUser.value = null
    await fetchCollaborators()
  } catch (err: any) {
    toast.add({ title: 'Gagal mengirim undangan', description: err.data?.message || err.message, color: 'error' })
  } finally {
    sendingInvitation.value = false
  }
}

const updateCollaboratorRole = async (id: string, type: 'ACTIVE' | 'PENDING', newRole: 'EDITOR' | 'VIEWER') => {
  try {
    await $fetch(`/api/families/${route.params.id}/collaborators`, {
      method: 'PATCH',
      body: { id, type, role: newRole }
    })
    toast.add({ title: 'Peran berhasil diperbarui', color: 'success' })
    await fetchCollaborators()
  } catch (err: any) {
    toast.add({ title: 'Gagal memperbarui peran', description: err.data?.message || err.message, color: 'error' })
  }
}

const removeCollaborator = async (id: string, type: 'ACTIVE' | 'PENDING') => {
  const confirmMsg = type === 'ACTIVE' 
    ? 'Hapus kolaborator ini dari keluarga? Mereka tidak akan bisa melihat/mengedit lagi.' 
    : 'Batalkan undangan kolaborasi ini?'
  if (!confirm(confirmMsg)) return

  try {
    await $fetch(`/api/families/${route.params.id}/collaborators`, {
      method: 'DELETE',
      body: { id, type }
    })
    toast.add({ title: type === 'ACTIVE' ? 'Kolaborator dihapus' : 'Undangan dibatalkan', color: 'success' })
    await fetchCollaborators()
  } catch (err: any) {
    toast.add({ title: 'Gagal menghapus', description: err.data?.message || err.message, color: 'error' })
  }
}

// Generate relations
const isRelationModalOpen = ref(false)
const relationTypeToAdd = ref<'parents' | 'partner' | 'sibling' | 'child' | null>(null)
const relationModalTitle = ref('')

const relationForm = ref({
  fullName: '',
  gender: 'UNKNOWN',
  fatherName: '',
  motherName: '',
  selectedPartnerId: ''
})

const availablePartners = computed(() => {
  const id = selectedNodeId.value
  if (!id) return []
  const spouseIds = new Set(treeMarriages.value
    .filter(link => link.partner1Id === id || link.partner2Id === id)
    .map(link => link.partner1Id === id ? link.partner2Id : link.partner1Id))
  return treeMembers.value.filter(member => spouseIds.has(member.id))
})

const childPartnerOptions = computed(() => {
  return [
    { label: 'Tidak Diketahui / Lainnya', value: '' },
    ...availablePartners.value.map(p => ({ label: p.fullName, value: p.id }))
  ]
})

const openAddParentsModal = () => {
  const selectedMember = treeMembers.value.find(member => member.id === selectedNodeId.value)
  const name = selectedMember?.fullName || 'Anggota'
  
  relationTypeToAdd.value = 'parents'
  relationModalTitle.value = 'Tambah Orang Tua'
  relationForm.value.fatherName = `Ayah dari ${name}`
  relationForm.value.motherName = `Ibu dari ${name}`
  isSlideoverOpen.value = false
  isRelationModalOpen.value = true
}

const openAddPartnerModal = () => {
  const selectedMember = treeMembers.value.find(member => member.id === selectedNodeId.value)
  const name = selectedMember?.fullName || 'Anggota'
  const oppGender = selectedMember?.gender === 'MALE' ? 'FEMALE' : selectedMember?.gender === 'FEMALE' ? 'MALE' : 'UNKNOWN'

  relationTypeToAdd.value = 'partner'
  relationModalTitle.value = 'Tambah Pasangan'
  relationForm.value.fullName = `Pasangan dari ${name}`
  relationForm.value.gender = oppGender
  isSlideoverOpen.value = false
  isRelationModalOpen.value = true
}

const openAddSiblingModal = () => {
  const selectedMember = treeMembers.value.find(member => member.id === selectedNodeId.value)
  const name = selectedMember?.fullName || 'Anggota'

  relationTypeToAdd.value = 'sibling'
  relationModalTitle.value = 'Tambah Saudara'
  relationForm.value.fullName = `Saudara dari ${name}`
  relationForm.value.gender = 'UNKNOWN'
  isSlideoverOpen.value = false
  isRelationModalOpen.value = true
}

const openAddChildModal = () => {
  const selectedMember = treeMembers.value.find(member => member.id === selectedNodeId.value)
  const name = selectedMember?.fullName || 'Anggota'

  relationTypeToAdd.value = 'child'
  relationModalTitle.value = 'Tambah Anak'
  relationForm.value.fullName = `Anak dari ${name}`
  relationForm.value.gender = 'UNKNOWN'
  
  relationForm.value.selectedPartnerId = availablePartners.value[0]?.id ?? ''
  
  isSlideoverOpen.value = false
  isRelationModalOpen.value = true
}

watch(isRelationModalOpen, (isOpen) => {
  if (!isOpen && selectedNodeId.value) {
    isSlideoverOpen.value = true
  }
})

const addDraftRelation = (relation: NewRelation) => {
  draft.value.relations.set(crypto.randomUUID(), relation)
}

const addParentLink = (parentId: string, childId: string, parentRole: ParentLink['parentRole']) => {
  addDraftRelation({ type: 'PARENT_CHILD', parentId, childId, parentRole, relationType: 'BIOLOGICAL' })
}

const addPartnerLink = (partner1Id: string, partner2Id: string) => {
  addDraftRelation({ type: 'MARRIAGE', partner1Id, partner2Id, status: 'MARRIED' })
}

const parentRoleFor = (id: string) => {
  const gender = treeMembers.value.find(member => member.id === id)?.gender
  return gender === 'MALE' ? 'FATHER' : gender === 'FEMALE' ? 'MOTHER' : 'PARENT'
}

const submitRelation = () => {
  const id = selectedNodeId.value
  const type = relationTypeToAdd.value
  if (!canChangeTree.value || !id || !type) return
  const names = type === 'parents' ? [relationForm.value.fatherName, relationForm.value.motherName] : [relationForm.value.fullName]
  if (names.some(name => !memberProfileSchema.shape.fullName.safeParse(name).success)) {
    toast.add({ title: 'Nama lengkap harus berisi 2 sampai 150 karakter.', color: 'warning' })
    return
  }

  if (type === 'parents') {
    const placement: TreePlacement = { direction: 'above', anchorIds: [id] }
    const father = addDraftMember({ ...emptyProfile, fullName: relationForm.value.fatherName.trim(), gender: 'MALE' }, placement)
    const mother = addDraftMember({ ...emptyProfile, fullName: relationForm.value.motherName.trim(), gender: 'FEMALE' }, placement)
    addParentLink(father, id, 'FATHER')
    addParentLink(mother, id, 'MOTHER')
    addPartnerLink(father, mother)
  } else {
    const gender = memberProfileSchema.shape.gender.parse(relationForm.value.gender)
    const partner = type === 'child' ? relationForm.value.selectedPartnerId : ''
    const related = addDraftMember({ ...emptyProfile, fullName: relationForm.value.fullName.trim(), gender }, {
      direction: type === 'child' ? 'below' : 'beside',
      anchorIds: partner ? [id, partner] : [id]
    })
    if (type === 'partner') {
      addPartnerLink(id, related)
    } else if (type === 'sibling') {
      for (const parent of treeRelations.value.filter(link => link.childId === id)) {
        addParentLink(parent.parentId, related, parent.parentRole)
      }
    } else {
      addParentLink(id, related, parentRoleFor(id))
      if (partner) addParentLink(partner, related, parentRoleFor(partner))
    }
  }

  isRelationModalOpen.value = false
  relationTypeToAdd.value = null
  relationForm.value = { fullName: '', gender: 'UNKNOWN', fatherName: '', motherName: '', selectedPartnerId: '' }
  generateTreeLayout()
}
</script>

<template>
  <div class="h-[calc(100vh-140px)] flex flex-col gap-4">
    <div class="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div>
        <div class="flex items-center gap-2">
          <NuxtLink to="/families" class="text-sm text-muted hover:text-primary transition-colors flex items-center gap-1">
            <UIcon name="i-lucide-arrow-left" class="size-4" />
            Kembali ke Daftar Keluarga
          </NuxtLink>
        </div>
        <h1 class="text-2xl font-semibold text-highlighted mt-1">
          Visualisasi: {{ family?.name }}
        </h1>
        <p class="text-xs text-muted">
          /{{ family?.slug }} &bull; Visibilitas: {{ family?.visibility }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <UButton
          icon="i-lucide-download"
          color="neutral"
          variant="outline"
          :loading="exportingTree"
          :disabled="!nodes.length"
          @click="exportTreeAsPng"
        >
          Export PNG
        </UButton>
        <UButton
          v-if="!editing && canEdit"
          icon="i-lucide-pencil"
          :disabled="savingTree"
          @click="startEditing"
        >
          Edit Pohon Keluarga
        </UButton>
        <UButton v-if="canChangeTree" icon="i-lucide-user-plus" variant="outline" @click="openCreateMode">
          Tambah Anggota
        </UButton>
        <UButton icon="i-lucide-history" color="neutral" variant="outline" @click="openAuditLogModal">
          Log Aktivitas
        </UButton>
        <FamilyShareLinks v-if="isOwnerOrAdmin" :family-id="String(route.params.id)" />
        <UButton v-if="isOwnerOrAdmin" icon="i-lucide-share-2" color="neutral" variant="outline" @click="openInvitationModal">
          Undangan
        </UButton>
        <UButton :to="`/families/${route.params.id}/settings`" icon="i-lucide-settings" color="neutral" variant="outline">
          Pengaturan
        </UButton>
      </div>
    </div>

    <div v-if="editing" class="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-default p-3">
      <div class="min-w-0 flex-1 basis-56 text-sm">
        <p class="font-medium text-highlighted">{{ reviewingLatest ? 'Pohon terbaru' : 'Mode edit' }}</p>
        <p v-if="saveError" role="alert" class="text-error">{{ saveError }}</p>
        <p v-else-if="reviewingLatest" class="text-muted">
          Periksa posisi dan detail anggota. Menerapkan ulang draf akan memakai perubahan Anda pada bagian yang sama.
        </p>
        <p v-else class="text-muted" aria-live="polite">
          {{ hasChanges ? 'Ada perubahan yang belum tersimpan.' : 'Geser node atau pilih anggota untuk mengedit.' }}
        </p>
      </div>
      <UButton color="neutral" variant="outline" :disabled="savingTree || !!pendingSave || loadingLatest" @click="cancelEditing">
        {{ hasChanges ? 'Batalkan Perubahan' : 'Keluar dari Mode Edit' }}
      </UButton>
      <UButton v-if="reviewingLatest" :disabled="!canEdit" @click="reapplyDraft">
        Terapkan Ulang Draf
      </UButton>
      <UButton v-else-if="treeConflict" :loading="loadingLatest" @click="reviewLatest">
        Tinjau Pohon Terbaru
      </UButton>
      <UButton v-else icon="i-lucide-save" :disabled="!hasChanges || !canEdit" :loading="savingTree" @click="saveTree">
        {{ pendingSave && !savingTree ? 'Coba Simpan Lagi' : 'Simpan Perubahan' }}
      </UButton>
    </div>

    <div class="flex-1 min-h-0 overflow-hidden rounded-xl border border-default bg-default relative">
      <ClientOnly>
        <VueFlow
          :nodes="nodes"
          :edges="edges"
          :nodes-draggable="canChangeTree"
          :nodes-connectable="false"
          :edges-updatable="false"
          :delete-key-code="null"
          fit-view-on-init
          class="h-full w-full"
          @node-click="onNodeClick"
          @node-drag-stop="onNodeDragStop"
          @nodes-change="onNodesChange"
        >
          <template #node-custom="{ data }">
            <div class="relative transition-all duration-200">
              <FamilyTreeNode
                :member="data"
                :variant="data.nodeViewMode"
                :settings="data.nodeSettings"
                :relation-label="data.relationLabel"
              />

              <!-- Standard Top/Bottom handles for parent-child relations -->
              <Handle type="target" :position="Position.Top" id="top" style="background: #94a3b8;" />
              <Handle type="source" :position="Position.Bottom" id="bottom" style="background: #94a3b8;" />

              <!-- Left side handles for partner connections -->
              <Handle type="source" :position="Position.Left" id="left-source" style="background: #10b981;" />
              <Handle type="target" :position="Position.Left" id="left-target" style="background: #10b981;" />

              <!-- Right side handles for partner connections -->
              <Handle type="source" :position="Position.Right" id="right-source" style="background: #10b981;" />
              <Handle type="target" :position="Position.Right" id="right-target" style="background: #10b981;" />
            </div>
          </template>
          <Background />
          <MiniMap />
          <Controls />
        </VueFlow>
      </ClientOnly>
    </div>

    <!-- Slideover (Flyout) Form -->
    <USlideover
      :open="isSlideoverOpen"
      :title="canChangeTree ? (selectedNodeId ? 'Edit Anggota Keluarga' : 'Tambah Anggota Keluarga') : 'Detail Anggota Keluarga'"
      :ui="{ content: 'max-w-md sm:max-w-lg' }"
      @update:open="setMemberPanelOpen"
    >
      <template #body>
        <div v-if="loadingMember" class="space-y-4" role="status" aria-label="Memuat biodata anggota" aria-busy="true">
          <p class="text-sm text-muted">Memuat biodata anggota…</p>
          <USkeleton v-for="item in 5" :key="item" class="h-16 w-full" />
        </div>
        <div v-else-if="memberLoadError" class="space-y-3" role="alert">
          <p class="text-sm text-muted">{{ memberLoadError }}</p>
          <UButton v-if="selectedNodeId" color="neutral" variant="outline" @click="onNodeClick({ node: { id: selectedNodeId } })">
            Coba Lagi
          </UButton>
        </div>
        <div v-else class="space-y-4">
          <div v-if="selectedNodeId && canChangeTree" class="space-y-3 pb-4 border-b border-default">
            <div class="space-y-3">
              <p class="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Tampilan Node</p>
              <div class="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
                <UFormField label="Variant">
                  <USelect v-model="selectedNodePreferenceMode" :items="nodePreferenceModeItems" class="w-full" />
                </UFormField>
                <UButton
                  icon="i-lucide-save"
                  color="primary"
                  variant="soft"
                  @click="applyNodePreference(selectedNodePreferenceMode === 'INHERIT' ? null : selectedNodePreferenceMode)"
                >
                  Terapkan Gaya
                </UButton>
                <UButton
                  icon="i-lucide-rotate-ccw"
                  color="neutral"
                  variant="outline"
                  @click="applyNodePreference(null)"
                >
                  Reset
                </UButton>
              </div>
            </div>

            <p class="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Hubungkan Relasi Baru</p>
            <div class="grid grid-cols-2 gap-3">
              <!-- Orang Tua -->
              <button 
                type="button"
                @click="openAddParentsModal"
                class="flex flex-col items-center gap-2 p-3 rounded-xl border border-default bg-elevated hover:bg-neutral-50 dark:hover:bg-neutral-900/50 transition-all text-center group cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <div class="size-9 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-500 group-hover:scale-110 transition-transform">
                  <UIcon name="i-lucide-users" class="size-5" />
                </div>
                <div class="text-xs font-semibold text-highlighted">Orang Tua</div>
              </button>

              <!-- Pasangan -->
              <button 
                type="button"
                @click="openAddPartnerModal"
                class="flex flex-col items-center gap-2 p-3 rounded-xl border border-default bg-elevated hover:bg-neutral-50 dark:hover:bg-neutral-900/50 transition-all text-center group cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <div class="size-9 rounded-xl bg-rose-500/10 flex items-center justify-center text-rose-500 group-hover:scale-110 transition-transform">
                  <UIcon name="i-lucide-heart" class="size-5" />
                </div>
                <div class="text-xs font-semibold text-highlighted">Pasangan</div>
              </button>

              <!-- Saudara -->
              <button 
                type="button"
                @click="openAddSiblingModal"
                class="flex flex-col items-center gap-2 p-3 rounded-xl border border-default bg-elevated hover:bg-neutral-50 dark:hover:bg-neutral-900/50 transition-all text-center group cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <div class="size-9 rounded-xl bg-indigo-500/10 flex items-center justify-center text-indigo-500 group-hover:scale-110 transition-transform">
                  <UIcon name="i-lucide-user-check" class="size-5" />
                </div>
                <div class="text-xs font-semibold text-highlighted">Saudara</div>
              </button>

              <!-- Anak -->
              <button 
                type="button"
                @click="openAddChildModal"
                class="flex flex-col items-center gap-2 p-3 rounded-xl border border-default bg-elevated hover:bg-neutral-50 dark:hover:bg-neutral-900/50 transition-all text-center group cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <div class="size-9 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-500 group-hover:scale-110 transition-transform">
                  <UIcon name="i-lucide-baby" class="size-5" />
                </div>
                <div class="text-xs font-semibold text-highlighted">Anak</div>
              </button>
            </div>
          </div>

          <UTabs :items="tabs" class="w-full">
            <!-- Basic Tab -->
            <template #basic>
              <fieldset :disabled="!canChangeTree" class="min-w-0 space-y-4 pt-4">
                <UFormField label="Nama Lengkap" name="fullName" required>
                  <UInput v-model="memberForm.fullName" required placeholder="Masukkan nama lengkap" class="w-full" />
                </UFormField>

                <UFormField label="Nama Panggilan" name="nickname">
                  <UInput v-model="memberForm.nickname" placeholder="Masukkan nama panggilan" class="w-full" />
                </UFormField>

                <UFormField label="Jenis Kelamin" name="gender">
                  <USelect v-model="memberForm.gender" :items="genderItems" class="w-full" />
                </UFormField>

                <UFormField label="Pekerjaan" name="occupation">
                  <UInput v-model="memberForm.occupation" placeholder="PNS, Swasta, dsb" class="w-full" />
                </UFormField>

                <UFormField label="Pendidikan" name="education">
                  <UInput v-model="memberForm.education" placeholder="S1, SMA, dsb" class="w-full" />
                </UFormField>

                <UFormField label="Agama" name="religion">
                  <UInput v-model="memberForm.religion" placeholder="Islam, Kristen, dsb" class="w-full" />
                </UFormField>
              </fieldset>
            </template>

            <!-- Life events Tab -->
            <template #life>
              <fieldset :disabled="!canChangeTree" class="min-w-0 space-y-4 pt-4">
                <UFormField label="Tempat Lahir" name="birthPlace">
                  <UInput v-model="memberForm.birthPlace" placeholder="Jakarta, dsb" class="w-full" />
                </UFormField>

                <UFormField label="Tanggal Lahir" name="birthDate">
                  <UInput v-model="memberForm.birthDate" type="date" class="w-full" />
                </UFormField>

                <div class="pt-2">
                  <UCheckbox v-model="memberForm.isAlive" label="Masih Hidup" />
                </div>

                <div v-if="!memberForm.isAlive" class="space-y-4 pt-2">
                  <UFormField label="Tempat Wafat" name="deathPlace">
                    <UInput v-model="memberForm.deathPlace" placeholder="Jakarta, dsb" class="w-full" />
                  </UFormField>

                  <UFormField label="Tanggal Wafat" name="deathDate">
                    <UInput v-model="memberForm.deathDate" type="date" class="w-full" />
                  </UFormField>
                </div>
              </fieldset>
            </template>

            <!-- Contact Tab -->
            <template #contact>
              <fieldset :disabled="!canChangeTree" class="min-w-0 space-y-4 pt-4">
                <UFormField label="Nomor Telepon" name="phone">
                  <UInput v-model="memberForm.phone" placeholder="0812xxxxxxxx" class="w-full" />
                </UFormField>

                <UFormField label="Email" name="email">
                  <UInput v-model="memberForm.email" type="email" placeholder="email@domain.com" class="w-full" />
                </UFormField>

                <UFormField label="Alamat Tempat Tinggal" name="address">
                  <UTextarea v-model="memberForm.address" placeholder="Tulis alamat lengkap" :rows="3" class="w-full" />
                </UFormField>
              </fieldset>
            </template>

            <!-- Extra Tab -->
            <template #extra>
              <fieldset :disabled="!canChangeTree" class="min-w-0 space-y-4 pt-4">
                <UFormField label="Foto Anggota" name="photoUpload">
                  <div class="flex items-center gap-3">
                    <UAvatar v-slot v-if="memberPhotoPreview" :src="memberPhotoPreview" size="lg" class="border border-default" />
                    <div v-else class="size-12 rounded-full bg-default flex items-center justify-center border border-default text-muted">
                      <UIcon name="i-lucide-user" class="size-6" />
                    </div>
                    <div v-if="canChangeTree" class="flex-1 space-y-1">
                      <input 
                        type="file" 
                        accept="image/jpeg,image/png,image/gif,image/webp"
                        class="hidden" 
                        ref="fileInputRef" 
                        @change="handleFileUpload" 
                      />
                      <div class="flex gap-2">
                        <UButton 
                          type="button" 
                          size="xs" 
                          color="neutral" 
                          variant="outline" 
                          icon="i-lucide-upload" 
                          @click="fileInputRef?.click()"
                        >
                          Pilih Foto
                        </UButton>
                        <UButton 
                          v-if="memberForm.photoUrl" 
                          type="button" 
                          size="xs" 
                          color="error" 
                          variant="subtle" 
                          icon="i-lucide-trash" 
                          @click="memberForm.photoUrl = ''"
                        >
                          Hapus
                        </UButton>
                      </div>
                      <p class="text-[10px] text-muted">Format JPG, PNG, GIF, atau WebP. Maksimal 2 MB.</p>
                    </div>
                  </div>
                </UFormField>

                <UFormField v-if="canChangeTree" label="Atau Gunakan URL Foto" name="photoUrl">
                  <UInput v-model="memberPhotoLink" placeholder="https://image-url.com/avatar.jpg" class="w-full" />
                </UFormField>

                <UFormField label="Biografi Singkat" name="bio">
                  <UTextarea v-model="memberForm.bio" placeholder="Tulis biografi singkat mengenai anggota keluarga ini" :rows="3" class="w-full" />
                </UFormField>

                <UFormField v-if="treeData?.role !== 'VIEWER'" label="Catatan Pribadi" name="notesPrivate">
                  <UTextarea v-model="memberForm.notesPrivate" placeholder="Catatan internal keluarga yang bersifat rahasia" :rows="3" class="w-full" />
                </UFormField>
              </fieldset>
            </template>
          </UTabs>
        </div>
      </template>

      <template #footer>
        <div class="flex justify-between items-center w-full">
          <div>
            <UButton 
              v-if="canChangeTree && selectedNodeId && !loadingMember && !memberLoadError"
              color="error" 
              variant="subtle" 
              icon="i-lucide-trash-2"
              @click="deleteMember"
            >
              Hapus Anggota
            </UButton>
          </div>
          <div class="flex gap-3">
            <UButton color="neutral" variant="outline" @click="setMemberPanelOpen(false)">
              {{ canChangeTree ? 'Tutup Formulir' : 'Tutup' }}
            </UButton>
            <UButton v-if="canChangeTree" :disabled="loadingMember || !!memberLoadError" @click="applyMember">
              Terapkan ke Draf
            </UButton>
          </div>
        </div>
      </template>
    </USlideover>

    <!-- Modal Interaktif Hubungan Relasi -->
    <UModal v-model:open="isRelationModalOpen" :title="relationModalTitle" description="Masukkan informasi nama untuk anggota keluarga baru yang akan ditambahkan.">
      <template #body>
        <div class="space-y-4 pt-2">
          <div v-if="relationTypeToAdd === 'parents'" class="space-y-4">
            <UFormField label="Nama Ayah" required>
              <UInput v-model="relationForm.fatherName" placeholder="Masukkan nama lengkap ayah" class="w-full" />
            </UFormField>
            <UFormField label="Nama Ibu" required>
              <UInput v-model="relationForm.motherName" placeholder="Masukkan nama lengkap ibu" class="w-full" />
            </UFormField>
          </div>

          <div v-else class="space-y-4">
            <UFormField label="Nama Lengkap" required>
              <UInput v-model="relationForm.fullName" placeholder="Masukkan nama lengkap" class="w-full" />
            </UFormField>
            <UFormField label="Jenis Kelamin">
              <USelect v-model="relationForm.gender" :items="genderItems" class="w-full" />
            </UFormField>
            <UFormField 
              v-if="relationTypeToAdd === 'child' && availablePartners.length > 0" 
              label="Pilih Orang Tua Kedua (Pasangan)"
            >
              <USelect 
                v-model="relationForm.selectedPartnerId" 
                :items="childPartnerOptions" 
                class="w-full" 
              />
            </UFormField>
          </div>
        </div>
      </template>
      <template #footer>
        <div class="flex justify-end gap-3 w-full">
          <UButton color="neutral" variant="outline" @click="isRelationModalOpen = false">
            Batal
          </UButton>
          <UButton color="primary" :disabled="!canChangeTree" @click="submitRelation">
            Tambah ke Draf
          </UButton>
        </div>
      </template>
    </UModal>

    <!-- Modal Undang Kolaborator -->
    <UModal v-model:open="isInvitationModalOpen" title="Undang Kolaborator" description="Undang pengguna lain untuk berkolaborasi mengedit atau melihat silsilah keluarga ini." :ui="{ content: 'max-w-lg' }">
      <template #body>
        <div class="space-y-6 pt-2">
          <!-- Search and Invite Area -->
          <div class="space-y-3 p-3.5 rounded-xl border border-default bg-elevated/40">
            <h3 class="text-xs font-semibold text-highlighted uppercase tracking-wider">Kirim Undangan Baru</h3>
            <div class="flex gap-2">
              <UInput 
                v-model="searchEmail" 
                placeholder="Masukkan email pengguna terdaftar" 
                type="email"
                class="flex-1"
                @keyup.enter="handleSearchUser"
              />
              <UButton 
                color="primary" 
                :loading="searchingEmail" 
                icon="i-lucide-search"
                @click="handleSearchUser"
              >
                Cari
              </UButton>
            </div>

            <!-- Search Result States -->
            <div v-if="searchError" class="p-3 text-xs text-error bg-error/10 rounded-lg flex items-center gap-2">
              <UIcon name="i-lucide-alert-circle" class="size-4 shrink-0" />
              <span>{{ searchError }}</span>
            </div>

            <div v-if="searchResultUser" class="p-3 rounded-lg border border-primary/20 bg-primary/5 flex items-center justify-between gap-4">
              <div class="min-w-0 flex-1 flex items-center gap-2.5">
                <UAvatar :src="searchResultUser.image" :alt="searchResultUser.name" size="sm" />
                <div class="min-w-0">
                  <p class="text-sm font-semibold text-highlighted truncate">{{ searchResultUser.name }}</p>
                  <p class="text-xs text-muted truncate">{{ searchResultUser.email }}</p>
                </div>
              </div>
              <div class="flex items-center gap-2">
                <USelect 
                  v-model="invitationRole" 
                  :items="[
                    { label: 'Viewer', value: 'VIEWER' },
                    { label: 'Editor', value: 'EDITOR' }
                  ]"
                  size="xs"
                  class="w-24"
                />
                <UButton 
                  color="primary" 
                  size="xs"
                  icon="i-lucide-send"
                  :loading="sendingInvitation"
                  @click="sendInvitation"
                >
                  Undang
                </UButton>
              </div>
            </div>
          </div>

          <!-- Collaborators List -->
          <div class="space-y-3">
            <h3 class="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Daftar Kolaborator & Undangan</h3>
            
            <div v-if="loadingCollaborators" class="space-y-2">
              <USkeleton v-for="i in 2" :key="i" class="h-12 w-full" />
            </div>

            <div v-else-if="!collaborators.active.length && !collaborators.pending.length" class="text-center py-6 text-sm text-muted">
              Belum ada kolaborator yang diundang.
            </div>

            <div v-else class="space-y-2 max-h-64 overflow-y-auto pr-1">
              <!-- Active Collaborators -->
              <div 
                v-for="collab in collaborators.active" 
                :key="collab.id"
                class="flex items-center justify-between p-2.5 rounded-lg border border-default bg-elevated/20 text-xs gap-3"
              >
                <div class="min-w-0 flex-1 flex items-center gap-2">
                  <UAvatar :src="collab.image" :alt="collab.name" size="xs" />
                  <div class="min-w-0">
                    <div class="flex items-center gap-1.5">
                      <p class="font-semibold text-highlighted truncate">{{ collab.name }}</p>
                      <UBadge size="xs" variant="subtle" color="success">Aktif</UBadge>
                    </div>
                    <p class="text-muted truncate">{{ collab.email }}</p>
                  </div>
                </div>
                <div class="flex items-center gap-1.5">
                  <USelect 
                    :model-value="collab.role"
                    :items="[
                      { label: 'Viewer', value: 'VIEWER' },
                      { label: 'Editor', value: 'EDITOR' }
                    ]"
                    size="xs"
                    class="w-24"
                    @update:model-value="(val) => updateCollaboratorRole(collab.id, 'ACTIVE', val as any)"
                  />
                  <UButton 
                    icon="i-lucide-trash" 
                    color="error" 
                    variant="subtle" 
                    size="xs"
                    @click="removeCollaborator(collab.id, 'ACTIVE')"
                  />
                </div>
              </div>

              <!-- Pending Invitations -->
              <div 
                v-for="invite in collaborators.pending" 
                :key="invite.id"
                class="flex items-center justify-between p-2.5 rounded-lg border border-default border-dashed bg-elevated/10 text-xs gap-3"
              >
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-1.5">
                    <p class="font-semibold text-highlighted truncate">{{ invite.email }}</p>
                    <UBadge size="xs" variant="subtle" color="warning">Tertunda</UBadge>
                  </div>
                  <p class="text-muted truncate">Kedaluwarsa: {{ new Date(invite.expiredAt).toLocaleDateString('id-ID') }}</p>
                </div>
                <div class="flex items-center gap-1.5">
                  <USelect 
                    :model-value="invite.role"
                    :items="[
                      { label: 'Viewer', value: 'VIEWER' },
                      { label: 'Editor', value: 'EDITOR' }
                    ]"
                    size="xs"
                    class="w-24"
                    @update:model-value="(val) => updateCollaboratorRole(invite.id, 'PENDING', val as any)"
                  />
                  <UButton 
                    icon="i-lucide-x" 
                    color="neutral" 
                    variant="subtle" 
                    size="xs"
                    @click="removeCollaborator(invite.id, 'PENDING')"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </template>
      <template #footer>
        <div class="flex justify-end w-full">
          <UButton color="neutral" variant="outline" @click="isInvitationModalOpen = false">
            Tutup
          </UButton>
        </div>
      </template>
    </UModal>

    <!-- Modal Log Aktivitas -->
    <UModal v-model:open="isAuditLogModalOpen" title="Log Aktivitas Keluarga" description="Daftar aktivitas penambahan, pembaruan, dan penghapusan anggota keluarga.">
      <template #body>
        <PaginatedCards
          :items="auditLogsList"
          label="catatan aktivitas"
          :page-size="4"
          grid-class="grid-cols-1"
          :pending="loadingAuditLogs"
          :error="auditLogsError"
          empty-icon="i-lucide-history"
          empty-title="Belum ada aktivitas tercatat"
          empty-description="Perubahan anggota keluarga akan muncul di sini."
          @retry="fetchAuditLogs"
        >
          <template #item="{ item: log }">
            <UCard as="article" :ui="{ body: 'flex items-start gap-3 p-3 sm:p-3' }">
              <UAvatar :src="log.user?.image" :alt="log.user?.name" size="sm" aria-hidden="true" />
              <div class="min-w-0 flex-1 text-sm wrap-anywhere">
                <p class="font-medium text-highlighted">{{ formatLogMessage(log) }}</p>
                <time :datetime="log.createdAt" class="mt-1 block text-muted">
                  {{ new Date(log.createdAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) }}
                </time>
                <p v-if="log.user?.email" class="text-muted">{{ log.user.email }}</p>
              </div>
            </UCard>
          </template>
        </PaginatedCards>
      </template>
      <template #footer>
        <div class="flex justify-end w-full">
          <UButton color="neutral" variant="outline" @click="isAuditLogModalOpen = false">
            Tutup
          </UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>
