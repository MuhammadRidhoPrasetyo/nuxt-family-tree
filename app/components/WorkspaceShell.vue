<script setup lang="ts">
import type { NavigationMenuItem } from '@nuxt/ui'

const props = defineProps<{
  title: string
  home: string
  icon: string
  homeLabel: string
  navigation: NavigationMenuItem[][]
}>()

const route = useRoute()
const open = ref(true)
const toggle = useTemplateRef('toggle')
const scrollPanel = useTemplateRef('scrollPanel')

const currentPage = computed(() => props.navigation.flat().find(item => {
  if (typeof item.to !== 'string') return false
  return route.path === item.to || (!item.exact && route.path.startsWith(`${item.to}/`))
}))

watch(() => route.path, () => {
  if (!route.hash) scrollPanel.value?.scrollTo({ top: 0 })
}, { flush: 'post' })

function closeMobileMenu() {
  if (!window.matchMedia('(min-width: 64rem)').matches) {
    open.value = false
  }
}

const navigationItems = computed(() => props.navigation.map(group => group.map(item => ({
  ...item,
  active: item === currentPage.value,
  onSelect: item.to ? closeMobileMenu : undefined
}))))

const menu = {
  content: {
    onCloseAutoFocus(event: Event) {
      event.preventDefault()
      toggle.value?.$el.focus()
    }
  }
}
</script>

<template>
  <div class="workspace-shell flex h-dvh overflow-hidden bg-elevated/60">
    <USidebar
      v-model:open="open"
      variant="inset"
      collapsible="icon"
      :title="title"
      :menu="menu"
      :ui="{ header: 'px-2.5', body: 'px-2.5 py-3' }"
    >
      <template #header="{ state, close }">
        <NuxtLink
          :to="home"
          :aria-label="homeLabel"
          class="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg px-2 outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary"
          :class="state === 'collapsed' ? 'justify-center' : ''"
          @click="closeMobileMenu"
        >
          <UIcon :name="icon" class="size-6 shrink-0 text-primary" />
          <span v-if="state === 'expanded'" class="truncate font-semibold tracking-tight text-highlighted">{{ title }}</span>
        </NuxtLink>
        <UButton
          icon="i-lucide-x"
          color="neutral"
          variant="ghost"
          aria-label="Tutup navigasi"
          class="min-h-11 min-w-11 justify-center lg:hidden"
          @click="close"
        />
      </template>

      <template #default="{ state }">
        <UNavigationMenu
          :aria-label="`Navigasi ${title}`"
          orientation="vertical"
          :items="navigationItems"
          :collapsed="state === 'collapsed'"
          tooltip
          :ui="{
            root: 'gap-4',
            label: 'text-muted',
            link: [
              'min-h-11 font-medium before:rounded-lg data-[active]:font-semibold data-[active]:before:bg-default',
              state === 'collapsed' && 'justify-center'
            ].filter(Boolean).join(' '),
            linkLabel: state === 'collapsed' ? 'block sr-only' : ''
          }"
        />
      </template>

    </USidebar>

    <div class="flex min-w-0 flex-1 flex-col overflow-hidden bg-default lg:my-4 lg:me-4 lg:rounded-xl lg:ring lg:ring-default">
      <header class="flex min-h-14 shrink-0 items-center gap-2 border-b border-default px-3 sm:px-5">
        <UButton
          ref="toggle"
          :icon="open ? 'i-lucide-panel-left-close' : 'i-lucide-panel-left-open'"
          color="neutral"
          variant="ghost"
          :aria-expanded="open"
          :aria-label="open ? 'Ciutkan navigasi' : 'Buka navigasi'"
          class="min-h-11 min-w-11 justify-center"
          @click="open = !open"
        />
        <span class="min-w-0 flex-1 truncate text-sm font-medium text-muted">{{ currentPage?.label ?? route.meta.title ?? title }}</span>
        <UColorModeButton class="min-h-11 min-w-11 justify-center" />
        <UserMenu />
      </header>

      <div ref="scrollPanel" class="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-y-contain">
        <main class="min-w-0 flex-auto p-4 sm:p-6 xl:p-8">
          <slot />
        </main>
        <footer class="shrink-0 border-t border-default px-4 py-3 text-center text-xs text-muted sm:px-6 xl:px-8">
          <AppCopyright />
        </footer>
      </div>
    </div>
  </div>
</template>

<style scoped>
:global(html:has(.workspace-shell)) {
  overflow: hidden;
}

:global(.light:has(.workspace-shell)) {
  --ui-primary: var(--ui-color-primary-800);
  --ui-success: var(--ui-color-success-800);
  --ui-info: var(--ui-color-info-800);
  --ui-warning: var(--ui-color-warning-800);
  --ui-error: var(--ui-color-error-800);
}
</style>
