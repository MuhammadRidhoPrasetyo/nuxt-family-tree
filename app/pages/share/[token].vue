<script setup lang="ts">
import { VueFlow, Handle, Position } from '@vue-flow/core'
import { Background } from '@vue-flow/background'
import { Controls } from '@vue-flow/controls'
import { MiniMap } from '@vue-flow/minimap'
import FamilyTreeNode from '~/components/family-tree/FamilyTreeNode.vue'

definePageMeta({ layout: false })
const route = useRoute()
const { data, error, refresh } = await useFetch(`/api/public/families/${route.params.token}`)
useSeoMeta({ title: () => data.value?.family.name || 'Silsilah Keluarga', robots: 'noindex, nofollow' })
useHead({ meta: [{ name: 'referrer', content: 'no-referrer' }] })
const expired = ref(false)
const checkExpiry = () => {
  if (data.value?.expiresAt && Date.now() >= new Date(data.value.expiresAt).getTime()) expired.value = true
}
let timer: ReturnType<typeof setInterval> | undefined
let expiryTimer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  checkExpiry()
  expiryTimer = setInterval(checkExpiry, 1000)
  timer = setInterval(async () => { checkExpiry(); await refresh() }, 30000)
})
onBeforeUnmount(() => { clearInterval(timer); clearInterval(expiryTimer) })
const layout = computed(() => buildFamilyTreeLayout(data.value?.members || [], data.value?.relations || [], data.value?.marriages || [],
  () => ({ nodeViewMode: 'CLASSIC_CARD', settings: {} }), () => 'Anggota Keluarga'))
</script>

<template>
  <main class="h-dvh w-screen bg-default relative">
    <div v-if="error || expired" class="h-full flex flex-col items-center justify-center gap-3 p-6 text-center">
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
</template>
