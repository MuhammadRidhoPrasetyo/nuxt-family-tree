<script setup lang="ts">
import { VueFlow, Handle, Position } from '@vue-flow/core'
import { Background } from '@vue-flow/background'
import { Controls } from '@vue-flow/controls'
import { MiniMap } from '@vue-flow/minimap'
import type { InternalApi } from 'nitropack'
import FamilyTreeNode from '~/components/family-tree/FamilyTreeNode.vue'

type SharedTree = Exclude<InternalApi['/api/public/families/:token']['get'], void>

definePageMeta({ layout: false, key: route => route.path })
const route = useRoute()
const endpoint = `/api/public/families/${route.params.token}`
const { data, error } = await useFetch<SharedTree>(endpoint)
useSeoMeta({ title: () => data.value?.family.name || 'Silsilah Keluarga', robots: 'noindex, nofollow' })
useHead({ meta: [{ name: 'referrer', content: 'no-referrer' }] })
if (import.meta.server) useResponseHeader('cache-control').value = 'no-store'
const expired = ref(false)
const unavailable = ref(false)
let pollTimer: ReturnType<typeof setTimeout> | undefined
let expiryTimer: ReturnType<typeof setTimeout> | undefined
let request: AbortController | undefined
let mounted = false

const scheduleExpiry = () => {
  clearTimeout(expiryTimer)
  if (!data.value?.expiresAt) return
  const remaining = new Date(data.value.expiresAt).getTime() - Date.now()
  if (remaining <= 0) {
    expired.value = true
    clearTimeout(pollTimer)
    request?.abort()
  } else if (remaining <= 2_147_483_647) {
    expiryTimer = setTimeout(scheduleExpiry, remaining)
  }
}

const canPoll = () => mounted && !document.hidden && !error.value && !expired.value && !unavailable.value

const poll = async () => {
  clearTimeout(pollTimer)
  if (!canPoll() || request) return

  const controller = new AbortController()
  request = controller
  const version = data.value?.treeVersion
  try {
    const response = await $fetch.raw<SharedTree>(endpoint, {
      headers: version === undefined ? {} : { 'if-none-match': `W/"${version}"` },
      signal: controller.signal,
      ignoreResponseError: true,
      retry: 0
    })
    if (controller.signal.aborted) return
    if (response.status === 404 || response.status === 410) {
      unavailable.value = true
      data.value = undefined
    } else if (response.status === 200 && response._data) {
      data.value = response._data
      scheduleExpiry()
    }
  } catch {
    // Retry transient network failures on the next poll.
  } finally {
    if (request === controller) {
      request = undefined
      if (canPoll()) pollTimer = setTimeout(poll, 30_000)
    }
  }
}

const onVisibilityChange = () => {
  clearTimeout(pollTimer)
  if (document.hidden) {
    request?.abort()
    request = undefined
    return
  }
  scheduleExpiry()
  void poll()
}

onMounted(() => {
  mounted = true
  scheduleExpiry()
  if (canPoll()) pollTimer = setTimeout(poll, 30_000)
  document.addEventListener('visibilitychange', onVisibilityChange)
})
onBeforeUnmount(() => {
  mounted = false
  clearTimeout(pollTimer)
  clearTimeout(expiryTimer)
  request?.abort()
  document.removeEventListener('visibilitychange', onVisibilityChange)
})
const layout = computed(() => buildFamilyTreeLayout(data.value?.members || [], data.value?.relations || [], data.value?.marriages || [],
  () => ({ nodeViewMode: 'CLASSIC_CARD', settings: {} }), () => 'Anggota Keluarga'))
</script>

<template>
  <div class="flex h-dvh flex-col bg-default">
    <main class="relative min-h-0 flex-1">
      <div v-if="error || expired || unavailable" class="h-full flex flex-col items-center justify-center gap-3 p-6 text-center">
        <UIcon name="i-lucide-link-2-off" class="size-10 text-muted" />
        <h1 class="text-xl font-semibold">Tautan tidak tersedia</h1>
        <p class="text-muted">Tautan tidak ditemukan, telah kedaluwarsa, atau telah dicabut. Minta tautan baru kepada pemilik keluarga.</p>
      </div>
      <template v-else>
        <header class="absolute top-4 left-4 right-4 z-10 pointer-events-none">
          <div class="inline-flex flex-col gap-1 rounded-xl border border-default bg-default/95 p-4 shadow-sm">
            <h1 class="font-semibold">{{ data?.family.name }}</h1>
            <p class="text-xs text-muted">Hanya lihat · Geser dan zoom untuk menjelajahi silsilah</p>
          </div>
        </header>
        <p v-if="!layout.nodes.length" class="absolute inset-0 flex items-center justify-center text-muted p-6 text-center">Tidak ada anggota yang dapat ditampilkan sesuai pengaturan privasi keluarga.</p>
        <ClientOnly>
          <VueFlow :nodes="layout.nodes" :edges="layout.edges" :nodes-draggable="false" :nodes-connectable="false" :elements-selectable="false" :edges-updatable="false" :delete-key-code="null" fit-view-on-init class="h-full w-full">
            <template #node-custom="{ data: member }">
              <FamilyTreeNode :member="member" :read-only="true" />
              <Handle id="top" type="target" :position="Position.Top" :connectable="false" />
              <Handle id="bottom" type="source" :position="Position.Bottom" :connectable="false" />
              <Handle id="left-source" type="source" :position="Position.Left" :connectable="false" />
              <Handle id="left-target" type="target" :position="Position.Left" :connectable="false" />
              <Handle id="right-source" type="source" :position="Position.Right" :connectable="false" />
              <Handle id="right-target" type="target" :position="Position.Right" :connectable="false" />
            </template>
            <Background />
            <MiniMap />
            <Controls :show-interactive="false" />
          </VueFlow>
        </ClientOnly>
      </template>
    </main>
    <footer class="shrink-0 border-t border-default px-4 py-2 text-center text-xs text-muted">
      <AppCopyright />
    </footer>
  </div>
</template>
