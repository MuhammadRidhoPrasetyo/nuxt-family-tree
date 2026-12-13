<script setup lang="ts" generic="T extends { id: string }">
import type { ButtonProps } from '@nuxt/ui'

const props = withDefaults(defineProps<{
  items: readonly T[]
  label: string
  pageSize?: number
  gridClass?: string
  pending?: boolean
  error?: boolean
  emptyIcon?: string
  emptyTitle: string
  emptyDescription?: string
  emptyActions?: ButtonProps[]
  resetKey?: string
}>(), {
  pageSize: 6,
  gridClass: 'sm:grid-cols-2'
})

const emit = defineEmits<{ retry: [] }>()

defineSlots<{ item(props: { item: T }): unknown }>()

const page = ref(1)
const results = useTemplateRef('results')
const total = computed(() => props.items.length)
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / props.pageSize)))
const start = computed(() => (page.value - 1) * props.pageSize)
const visibleItems = computed(() => props.items.slice(start.value, start.value + props.pageSize))

watch(() => props.resetKey, () => { page.value = 1 })
watch(pageCount, (count) => { page.value = Math.min(page.value, count) })

async function changePage(value: number) {
  if (page.value === value) return
  page.value = value
  await nextTick()
  results.value?.focus({ preventScroll: true })
  results.value?.scrollIntoView({ block: 'start' })
}
</script>

<template>
  <div :aria-busy="pending || undefined">
    <div v-if="pending && !total" class="grid gap-3 sm:gap-4" :class="gridClass" role="status">
      <span class="sr-only">Memuat {{ label }}</span>
      <USkeleton v-for="n in 3" :key="n" class="h-56 rounded-xl" />
    </div>

    <UEmpty
      v-else-if="error"
      :as="{ title: 'h2' }"
      role="alert"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="`Gagal memuat ${label}`"
      :actions="[{ label: 'Coba lagi', color: 'neutral', variant: 'outline', onClick: () => emit('retry') }]"
    />

    <UEmpty
      v-else-if="!total"
      :as="{ title: 'h2' }"
      variant="subtle"
      :icon="emptyIcon"
      :title="emptyTitle"
      :description="emptyDescription"
      :actions="emptyActions"
    />

    <template v-else>
      <ul
        ref="results"
        role="list"
        tabindex="-1"
        :aria-label="label"
        class="grid scroll-mt-3 gap-3 rounded-lg focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary sm:gap-4"
        :class="gridClass"
      >
        <li v-for="item in visibleItems" :key="item.id" class="min-w-0">
          <slot name="item" :item="item" />
        </li>
      </ul>

      <div class="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-default pt-3">
        <p aria-live="polite" class="text-sm tabular-nums text-muted">
          <template v-if="pageCount > 1">{{ start + 1 }}–{{ start + visibleItems.length }} dari </template>{{ total }} {{ label }}
        </p>
        <UPagination
          v-if="pageCount > 1"
          :page="page"
          as="nav"
          :aria-label="`Halaman ${label}`"
          :items-per-page="pageSize"
          :total="total"
          :sibling-count="0"
          variant="ghost"
          active-variant="soft"
          :ui="{ first: 'hidden sm:inline-flex', last: 'hidden sm:inline-flex', prev: 'min-h-11', next: 'min-h-11', item: 'min-h-11' }"
          @update:page="changePage"
        />
      </div>
    </template>
  </div>
</template>
