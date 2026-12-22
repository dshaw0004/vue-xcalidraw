<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  Database,
  Download,
  FolderOpen,
  Grid3x3,
  Keyboard,
  Magnet,
  Menu,
  Moon,
  Presentation,
  Save,
  Sun,
  Trash2,
} from 'lucide-vue-next'
import { CANVAS_BG_DARK, CANVAS_BG_LIGHT } from '../types/canvas'
import { useCanvasStore } from '../composables/useCanvasStore'
import { downloadSceneJson } from '../utils/storage'

const emit = defineEmits<{
  openFile: []
  openExport: []
  openShortcuts: []
}>()

const store = useCanvasStore()
const { appState } = store

const isOpen = ref(false)
const wrapperRef = ref<HTMLDivElement | null>(null)

const bgSwatches = computed(() =>
  appState.theme === 'dark' ? CANVAS_BG_DARK : CANVAS_BG_LIGHT
)

function toggleMenu() {
  isOpen.value = !isOpen.value
}

function close() {
  isOpen.value = false
}

function onClickOutside(e: MouseEvent) {
  if (isOpen.value && wrapperRef.value && !wrapperRef.value.contains(e.target as Node)) {
    isOpen.value = false
  }
}

function handleSave() {
  downloadSceneJson(store.elements.value, appState)
  store.showToast('Scene saved as JSON', 'success', 1800)
  close()
}

function handleSaveLocally() {
  store.saveLocally()
  close()
}

function handleClear() {
  if (store.activeElements.value.length === 0) {
    close()
    return
  }
  store.clearCanvas()
  close()
}

onMounted(() => {
  window.addEventListener('pointerdown', onClickOutside)
})

onBeforeUnmount(() => {
  window.removeEventListener('pointerdown', onClickOutside)
})
</script>

<template>
  <div ref="wrapperRef" class="menu-wrapper">
    <button
      class="icon-btn island menu-trigger"
      :class="{ active: isOpen }"
      title="Menu"
      aria-label="Open menu"
      :aria-expanded="isOpen"
      @click="toggleMenu"
    >
      <Menu :size="18" />
    </button>

    <Transition name="dropdown">
      <div v-if="isOpen" class="menu-dropdown island" role="menu">
        <button class="menu-item" role="menuitem" @click="emit('openFile'); close()">
          <FolderOpen :size="15" />
          <span class="menu-text">Open</span>
          <span class="menu-shortcut">Ctrl+O</span>
        </button>

        <button class="menu-item" role="menuitem" @click="handleSaveLocally">
          <Database :size="15" />
          <span class="menu-text">Save locally</span>
        </button>

        <button class="menu-item" role="menuitem" @click="handleSave">
          <Save :size="15" />
          <span class="menu-text">Save to file</span>
          <span class="menu-shortcut">Ctrl+S</span>
        </button>

        <button class="menu-item" role="menuitem" @click="emit('openExport'); close()">
          <Download :size="15" />
          <span class="menu-text">Export image...</span>
          <span class="menu-shortcut">Ctrl+E</span>
        </button>

        <button class="menu-item" role="menuitem" @click="store.enterPresentationMode(); close()">
          <Presentation :size="15" />
          <span class="menu-text">Presentation mode</span>
          <span class="menu-shortcut">Alt+P</span>
        </button>

        <div class="divider-h" />

        <button class="menu-item" role="menuitem" @click="appState.showGrid = !appState.showGrid">
          <Grid3x3 :size="15" />
          <span class="menu-text">Toggle grid</span>
          <span class="menu-pill" :class="{ on: appState.showGrid }">
            {{ appState.showGrid ? 'On' : 'Off' }}
          </span>
        </button>

        <button class="menu-item" role="menuitem" @click="appState.snapToGrid = !appState.snapToGrid">
          <Magnet :size="15" />
          <span class="menu-text">Snap to grid</span>
          <span class="menu-pill" :class="{ on: appState.snapToGrid }">
            {{ appState.snapToGrid ? 'On' : 'Off' }}
          </span>
        </button>

        <button
          class="menu-item"
          role="menuitem"
          @click="store.setTheme(appState.theme === 'dark' ? 'light' : 'dark')"
        >
          <Sun v-if="appState.theme === 'dark'" :size="15" />
          <Moon v-else :size="15" />
          <span class="menu-text">{{ appState.theme === 'dark' ? 'Light mode' : 'Dark mode' }}</span>
        </button>

        <button class="menu-item" role="menuitem" @click="emit('openShortcuts'); close()">
          <Keyboard :size="15" />
          <span class="menu-text">Keyboard shortcuts</span>
          <span class="menu-shortcut">?</span>
        </button>

        <div class="divider-h" />

        <button class="menu-item danger" role="menuitem" @click="handleClear">
          <Trash2 :size="15" />
          <span class="menu-text">Reset the canvas</span>
        </button>

        <div class="divider-h" />

        <div class="bg-section">
          <div class="bg-label">Canvas background</div>
          <div class="bg-swatches">
            <button
              v-for="color in bgSwatches"
              :key="color"
              class="bg-swatch"
              :class="{ active: appState.canvasBackground === color }"
              :style="{ backgroundColor: color }"
              :title="color"
              @click="appState.canvasBackground = color"
            />
            <label class="bg-swatch bg-custom" title="Custom canvas color">
              <input
                type="color"
                :value="appState.canvasBackground"
                @input="appState.canvasBackground = ($event.target as HTMLInputElement).value"
              />
            </label>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.menu-wrapper {
  position: absolute;
  top: 14px;
  left: 14px;
  z-index: 40;
}

.menu-trigger {
  width: 38px;
  height: 38px;
}

.menu-dropdown {
  position: absolute;
  top: 46px;
  left: 0;
  width: 238px;
  padding: 6px;
  box-shadow: var(--shadow-lg);
}

.menu-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 7px;
  font-size: 13px;
  color: var(--text-primary);
  text-align: left;
  transition: background-color 0.12s ease;
}

.menu-item:hover {
  background: var(--surface-hover);
}

.menu-item.danger {
  color: var(--color-danger);
}

.menu-item.danger:hover {
  background: var(--color-danger-soft);
}

.menu-text {
  flex: 1;
}

.menu-shortcut {
  font-size: 11px;
  color: var(--text-muted);
}

.menu-pill {
  font-size: 10.5px;
  font-weight: 600;
  padding: 2px 6px;
  border-radius: 999px;
  background: var(--surface-subtle);
  color: var(--text-muted);
}

.menu-pill.on {
  background: var(--color-primary-soft);
  color: var(--color-primary-soft-text);
}

.bg-section {
  padding: 4px 10px 6px;
}

.bg-label {
  font-size: 11px;
  color: var(--text-secondary);
  margin-bottom: 6px;
}

.bg-swatches {
  display: flex;
  align-items: center;
  gap: 7px;
}

.bg-swatch {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  border: 1px solid var(--surface-border);
  cursor: pointer;
  overflow: hidden;
}

.bg-swatch.active {
  box-shadow: 0 0 0 2px var(--surface-bg), 0 0 0 3.5px var(--color-primary);
}

.bg-custom {
  background: conic-gradient(from 0deg, #ff6b6b, #ffd43b, #69db7c, #4dabf7, #9775fa, #ff6b6b);
}

.bg-custom input {
  opacity: 0;
  width: 100%;
  height: 100%;
  cursor: pointer;
}

.dropdown-enter-active,
.dropdown-leave-active {
  transition: opacity 0.14s ease, transform 0.14s ease;
}
.dropdown-enter-from,
.dropdown-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.98);
}
</style>
