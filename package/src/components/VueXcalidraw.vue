<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import CanvasStage from './CanvasStage.vue'
import Toolbar from './Toolbar.vue'
import StylePanel from './StylePanel.vue'
import MainMenu from './MainMenu.vue'
import BottomBar from './BottomBar.vue'
import PresentationBar from './PresentationBar.vue'
import ExportModal from './ExportModal.vue'
import ShortcutsModal from './ShortcutsModal.vue'
import Toast from './Toast.vue'
import { useCanvasStore } from '../composables/useCanvasStore'
import { downloadSceneJson, parseSceneJson } from '../utils/storage'
import { exportToSvgString, renderExportCanvas } from '../utils/renderer'
import type { AppState, CanvasElement, Theme } from '../types/canvas'

export interface VueXcalidrawProps {
  /** Initial elements to populate the canvas when mounted (ignored if localStorage has saved data unless storageKey is null). */
  initialElements?: CanvasElement[]
  /** Initial or controlled color theme ('light' | 'dark'). */
  theme?: Theme
  /** Whether to show the dot grid on initial mount. */
  showGrid?: boolean
  /** Start directly in read-only presentation mode (pan & zoom only). */
  readOnly?: boolean
  /** localStorage key for auto-persistence. Pass null to disable persistence. */
  storageKey?: string | null
  /** CSS width for the editor container. */
  width?: string
  /** CSS height for the editor container. */
  height?: string
}

const props = withDefaults(defineProps<VueXcalidrawProps>(), {
  initialElements: undefined,
  theme: undefined,
  showGrid: undefined,
  readOnly: false,
  storageKey: 'vue_xcalidraw_scene_v1',
  width: '100%',
  height: '100%',
})

const emit = defineEmits<{
  change: [elements: CanvasElement[]]
  themeChange: [theme: Theme]
  presentationChange: [active: boolean]
  ready: [api: ReturnType<typeof useCanvasStore>]
}>()

const store = useCanvasStore()
const { appState } = store

const stageRef = ref<InstanceType<typeof CanvasStage> | null>(null)
const imageInputRef = ref<HTMLInputElement | null>(null)
const openInputRef = ref<HTMLInputElement | null>(null)

const showExport = ref(false)
const showShortcuts = ref(false)

function pickImage() {
  imageInputRef.value?.click()
}

function triggerOpenFile() {
  openInputRef.value?.click()
}

async function onImageSelected(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  await store.insertImageFile(file)
}

async function onSceneFileSelected(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try {
    const text = await file.text()
    const parsed = parseSceneJson(text)
    store.replaceScene(parsed.elements, parsed.appState)
  } catch (err) {
    store.showToast(err instanceof Error ? err.message : 'Failed to open file', 'error')
  }
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable
}

function onKeyDown(e: KeyboardEvent) {
  const mod = e.ctrlKey || e.metaKey
  const key = e.key.toLowerCase()

  // Toggle presentation mode from anywhere (Alt+P)
  if (e.altKey && key === 'p') {
    e.preventDefault()
    store.togglePresentationMode()
    return
  }

  // Presentation mode: only allow view/zoom/export/exit keys
  if (appState.presentationMode) {
    if (e.key === 'Escape') {
      if (showExport.value) showExport.value = false
      else store.exitPresentationMode()
      return
    }
    if (mod) {
      if (key === '=' || key === '+') {
        e.preventDefault()
        store.zoomBy(1.15)
      } else if (key === '-') {
        e.preventDefault()
        store.zoomBy(1 / 1.15)
      } else if (key === '0') {
        e.preventDefault()
        store.resetZoom()
      } else if (key === 'e') {
        e.preventDefault()
        showExport.value = true
      }
      return
    }
    if (e.shiftKey && e.key === '!') {
      e.preventDefault()
      store.zoomToFit()
    }
    return
  }

  // Modals close on Escape
  if (e.key === 'Escape') {
    if (showExport.value) {
      showExport.value = false
      return
    }
    if (showShortcuts.value) {
      showShortcuts.value = false
      return
    }
    if (appState.editingTextId) {
      store.commitEditingText()
      return
    }
    appState.selectedIds = []
    store.setTool('selection')
    return
  }

  if (isTypingTarget(e.target) || appState.editingTextId) return

  if (e.code === 'Space') {
    e.preventDefault()
    stageRef.value?.setSpacePressed(true)
    return
  }

  // Cmd/Ctrl shortcuts
  if (mod) {
    if (key === 'z') {
      e.preventDefault()
      if (e.shiftKey) store.redo()
      else store.undo()
      return
    }
    if (key === 'y') {
      e.preventDefault()
      store.redo()
      return
    }
    if (key === 'a') {
      e.preventDefault()
      store.selectAll()
      return
    }
    if (key === 'c') {
      e.preventDefault()
      store.copySelected()
      return
    }
    if (key === 'x') {
      e.preventDefault()
      store.cutSelected()
      return
    }
    if (key === 'v') {
      // Handled by the window 'paste' event listener (supports both images and elements)
      return
    }
    if (key === 'd') {
      e.preventDefault()
      store.duplicateSelected()
      return
    }
    if (key === 'g') {
      e.preventDefault()
      if (e.shiftKey) store.ungroupSelected()
      else store.groupSelected()
      return
    }
    if (key === 's') {
      e.preventDefault()
      downloadSceneJson(store.elements.value, appState)
      store.showToast('Scene saved as JSON', 'success', 1800)
      return
    }
    if (key === 'o') {
      e.preventDefault()
      triggerOpenFile()
      return
    }
    if (key === 'e') {
      e.preventDefault()
      showExport.value = true
      return
    }
    if (key === '=' || key === '+') {
      e.preventDefault()
      store.zoomBy(1.15)
      return
    }
    if (key === '-') {
      e.preventDefault()
      store.zoomBy(1 / 1.15)
      return
    }
    if (key === '0') {
      e.preventDefault()
      store.resetZoom()
      return
    }
    if (e.key === ']' || e.key === '}') {
      e.preventDefault()
      if (e.shiftKey) store.bringToFront()
      else store.bringForward()
      return
    }
    if (e.key === '[' || e.key === '{') {
      e.preventDefault()
      if (e.shiftKey) store.sendToBack()
      else store.sendBackward()
      return
    }
    return
  }

  // Press Enter on a selected text element or shape to edit its text inline
  if (e.key === 'Enter' && appState.selectedIds.length === 1) {
    const sel = store.selectedElements.value[0]
    if (
      sel &&
      (sel.type === 'text' ||
        sel.type === 'rectangle' ||
        sel.type === 'diamond' ||
        sel.type === 'ellipse')
    ) {
      e.preventDefault()
      if (sel.type !== 'text') store.pushHistory()
      store.startEditingText(sel.id)
      return
    }
  }

  // Delete / Backspace
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (appState.selectedIds.length > 0) {
      e.preventDefault()
      store.deleteSelected()
    }
    return
  }

  // Arrow nudging
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
    if (appState.selectedIds.length > 0) {
      e.preventDefault()
      const step = e.shiftKey ? 10 : 1
      const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0
      const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0
      store.nudgeSelected(dx, dy)
    }
    return
  }

  // Zoom to fit
  if (e.shiftKey && e.key === '!') {
    e.preventDefault()
    store.zoomToFit()
    return
  }

  // Shortcuts help
  if (e.key === '?') {
    showShortcuts.value = !showShortcuts.value
    return
  }

  // Single-key tool shortcuts
  switch (key) {
    case 'v':
    case '1':
      store.setTool('selection')
      break
    case 'h':
      store.setTool('hand')
      break
    case 'r':
    case '2':
      store.setTool('rectangle')
      break
    case 'd':
    case '3':
      store.setTool('diamond')
      break
    case 'o':
    case '4':
      store.setTool('ellipse')
      break
    case 'a':
    case '5':
      store.setTool('arrow')
      break
    case 'l':
    case '6':
      store.setTool('line')
      break
    case 'p':
    case '7':
      store.setTool('freedraw')
      break
    case 't':
    case '8':
      store.setTool('text')
      break
    case '9':
      pickImage()
      break
    case 'e':
    case '0':
      store.setTool('eraser')
      break
    case 'q':
      store.toggleToolLock()
      break
  }
}

function onKeyUp(e: KeyboardEvent) {
  if (e.code === 'Space') {
    stageRef.value?.setSpacePressed(false)
  }
}

async function onPaste(e: ClipboardEvent) {
  if (appState.presentationMode || isTypingTarget(e.target) || appState.editingTextId) return
  const items = e.clipboardData?.items
  if (items) {
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile()
        if (file) {
          e.preventDefault()
          await store.insertImageFile(file)
          return
        }
      }
    }
  }
  store.pasteClipboard()
}

// React to external prop changes
watch(
  () => props.theme,
  (t) => {
    if (t) store.setTheme(t)
  }
)

watch(
  () => props.readOnly,
  (ro) => {
    if (ro) store.enterPresentationMode()
    else store.exitPresentationMode()
  }
)

watch(
  () => appState.theme,
  (t) => emit('themeChange', t)
)

watch(
  () => appState.presentationMode,
  (active) => emit('presentationChange', active)
)

watch(
  () => store.elements.value,
  (els) => emit('change', els),
  { deep: false }
)

onMounted(() => {
  store.configureStorage(props.storageKey)
  if (props.theme) store.setTheme(props.theme)
  if (typeof props.showGrid === 'boolean') appState.showGrid = props.showGrid
  if (props.initialElements && props.initialElements.length > 0 && store.activeElements.value.length === 0) {
    store.replaceScene(props.initialElements)
  }
  if (props.readOnly) {
    store.enterPresentationMode()
  }

  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('paste', onPaste)
  emit('ready', store)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
  window.removeEventListener('paste', onPaste)
})

defineExpose({
  getElements: () => store.activeElements.value,
  loadScene: (nextElements: CanvasElement[], nextState?: Partial<AppState>) =>
    store.replaceScene(nextElements, nextState),
  clearCanvas: () => store.clearCanvas(),
  saveLocally: () => store.saveLocally(),
  zoomToFit: () => store.zoomToFit(),
  resetZoom: () => store.resetZoom(),
  enterPresentationMode: () => store.enterPresentationMode(),
  exitPresentationMode: () => store.exitPresentationMode(),
  setTheme: (theme: Theme) => store.setTheme(theme),
  exportPng: (options?: { background?: boolean; padding?: number; scale?: number }) =>
    renderExportCanvas(store.elements.value, {
      background: options?.background === false ? null : appState.canvasBackground,
      padding: options?.padding ?? 24,
      scale: options?.scale ?? 2,
      theme: appState.theme,
    }),
  exportSvg: (options?: { background?: boolean; padding?: number }) =>
    exportToSvgString(store.elements.value, {
      background: options?.background === false ? null : appState.canvasBackground,
      padding: options?.padding ?? 24,
      theme: appState.theme,
    }),
})
</script>

<template>
  <div
    class="vx-root"
    :data-theme="appState.theme"
    :style="{ width: props.width, height: props.height }"
  >
    <CanvasStage ref="stageRef" />

    <template v-if="!appState.presentationMode">
      <MainMenu
        @open-file="triggerOpenFile"
        @open-export="showExport = true"
        @open-shortcuts="showShortcuts = true"
      />

      <Toolbar @pick-image="pickImage" />

      <StylePanel />

      <BottomBar
        @open-export="showExport = true"
        @open-shortcuts="showShortcuts = true"
        @enter-presentation="store.enterPresentationMode()"
      />
    </template>

    <PresentationBar v-else @open-export="showExport = true" />

    <ExportModal v-if="showExport" @close="showExport = false" />
    <ShortcutsModal v-if="showShortcuts" @close="showShortcuts = false" />
    <Toast />

    <!-- Hidden file inputs -->
    <input
      ref="imageInputRef"
      type="file"
      accept="image/*"
      hidden
      @change="onImageSelected"
    />
    <input
      ref="openInputRef"
      type="file"
      accept=".json,.vue-xcalidraw,.vuecalidraw,.excalidraw,application/json"
      hidden
      @change="onSceneFileSelected"
    />
  </div>
</template>
