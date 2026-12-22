import { computed, reactive, ref, watch } from 'vue'
import type {
  AppState,
  CanvasElement,
  HistorySnapshot,
  ImageElement,
  ShapeElement,
  TextElement,
  Theme,
  ToastItem,
  ToolType,
} from '../types/canvas'
import { DEFAULT_APP_STATE } from '../types/canvas'
import {
  cloneElements,
  deepCloneElement,
  getCommonBounds,
  updateTextMetrics,
} from '../utils/geometry'
import { createId, createSeed } from '../utils/id'
import { cleanDanglingBindings, updateBoundArrows } from '../utils/binding'
import {
  loadImageDimensions,
  loadSceneFromStorage,
  readFileAsDataUrl,
  saveSceneToStorage,
} from '../utils/storage'
import { clearRendererCache } from '../utils/renderer'

const MAX_HISTORY = 100

// Singleton state shared across all components
const elements = ref<CanvasElement[]>([])
const appState = reactive<AppState>({ ...DEFAULT_APP_STATE })
const undoStack = ref<HistorySnapshot[]>([])
const redoStack = ref<HistorySnapshot[]>([])
const clipboard = ref<CanvasElement[]>([])
const toasts = ref<ToastItem[]>([])
const renderVersion = ref(0)
let toastCounter = 1
let saveTimer: ReturnType<typeof setTimeout> | null = null
let initialized = false
let toolBeforePresentation: ToolType = 'selection'
let currentStorageKey: string | null = 'vue_xcalidraw_scene_v1'
let loadedStorageKey: string | null = null
let viewportWidth = 0
let viewportHeight = 0

function setViewportSize(w: number, h: number) {
  if (w > 0) viewportWidth = w
  if (h > 0) viewportHeight = h
}

function getViewportSize(): { width: number; height: number } {
  if (viewportWidth > 0 && viewportHeight > 0) {
    return { width: viewportWidth, height: viewportHeight }
  }
  if (typeof window !== 'undefined') {
    return { width: window.innerWidth, height: window.innerHeight }
  }
  return { width: 800, height: 600 }
}

function bumpRender() {
  renderVersion.value++
}

function scheduleSave() {
  if (!currentStorageKey || typeof window === 'undefined') return
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    saveSceneToStorage(elements.value, appState, currentStorageKey)
  }, 300)
}

function saveLocally() {
  if (saveTimer) {
    clearTimeout(saveTimer)
    saveTimer = null
  }
  const result = saveSceneToStorage(elements.value, appState, currentStorageKey)
  if (result.ok) {
    showToast('Diagram saved locally', 'success', 2000)
  } else {
    showToast(result.error || 'Could not save diagram locally', 'error', 4500)
  }
  return result
}

function configureStorage(storageKey: string | null) {
  currentStorageKey = storageKey
  if (!storageKey || typeof window === 'undefined' || loadedStorageKey === storageKey) return
  loadedStorageKey = storageKey
  const saved = loadSceneFromStorage(storageKey)
  if (saved) {
    elements.value = saved.elements.map((el) => ({ ...el, version: el.version || 1 }))
    if (saved.appState) {
      if (saved.appState.theme) appState.theme = saved.appState.theme
      if (saved.appState.canvasBackground) appState.canvasBackground = saved.appState.canvasBackground
      if (typeof saved.appState.showGrid === 'boolean') appState.showGrid = saved.appState.showGrid
      if (typeof saved.appState.gridSize === 'number') appState.gridSize = saved.appState.gridSize
    }
    clearRendererCache()
    bumpRender()
  }
}

function showToast(message: string, kind: ToastItem['kind'] = 'info', duration = 2200) {
  const id = toastCounter++
  toasts.value.push({ id, message, kind })
  setTimeout(() => {
    const idx = toasts.value.findIndex((t) => t.id === id)
    if (idx !== -1) toasts.value.splice(idx, 1)
  }, duration)
}

function initStore() {
  if (initialized) return
  initialized = true

  watch(
    () => [
      appState.canvasBackground,
      appState.showGrid,
      appState.theme,
      appState.gridSize,
    ],
    () => {
      scheduleSave()
      bumpRender()
    }
  )
}

function createSnapshot(): HistorySnapshot {
  return {
    elements: cloneElements(elements.value.filter((e) => !e.isDeleted)),
    selectedIds: [...appState.selectedIds],
  }
}

function pushHistory(snapshot?: HistorySnapshot) {
  undoStack.value.push(snapshot ?? createSnapshot())
  if (undoStack.value.length > MAX_HISTORY) {
    undoStack.value.shift()
  }
  redoStack.value = []
}

function applySnapshot(snapshot: HistorySnapshot) {
  elements.value = cloneElements(snapshot.elements)
  appState.selectedIds = [...snapshot.selectedIds]
  appState.editingTextId = null
  appState.pendingErasedIds = []
  scheduleSave()
  bumpRender()
}

function undo() {
  if (undoStack.value.length === 0) return
  redoStack.value.push(createSnapshot())
  const prev = undoStack.value.pop()!
  applySnapshot(prev)
}

function redo() {
  if (redoStack.value.length === 0) return
  undoStack.value.push(createSnapshot())
  const next = redoStack.value.pop()!
  applySnapshot(next)
}

const activeElements = computed(() => elements.value.filter((e) => !e.isDeleted))

const selectedElements = computed(() => {
  const set = new Set(appState.selectedIds)
  return elements.value.filter((e) => !e.isDeleted && set.has(e.id))
})

const canUndo = computed(() => undoStack.value.length > 0)
const canRedo = computed(() => redoStack.value.length > 0)

function setTool(tool: ToolType) {
  if (appState.editingTextId && tool !== 'text') {
    commitEditingText()
  }
  appState.tool = tool
  if (tool !== 'selection') {
    appState.selectedIds = []
  }
  appState.pendingErasedIds = []
  bumpRender()
}

function toggleToolLock() {
  appState.toolLocked = !appState.toolLocked
}

function enterPresentationMode() {
  if (appState.presentationMode) return
  if (appState.editingTextId) {
    commitEditingText(undefined, false)
  }
  toolBeforePresentation = appState.tool
  appState.presentationMode = true
  appState.tool = 'hand'
  appState.selectedIds = []
  appState.marquee = null
  appState.pendingErasedIds = []
  appState.suggestedBindingId = null
  if (activeElements.value.length > 0) {
    zoomToFit()
  }
  bumpRender()
}

function exitPresentationMode() {
  if (!appState.presentationMode) return
  appState.presentationMode = false
  appState.tool = toolBeforePresentation
  bumpRender()
}

function togglePresentationMode() {
  if (appState.presentationMode) exitPresentationMode()
  else enterPresentationMode()
}

function setTheme(theme: Theme) {
  if (appState.theme === theme) return
  appState.theme = theme
  if (theme === 'dark') {
    if (appState.canvasBackground === '#ffffff' || appState.canvasBackground === '#f8f9fa') {
      appState.canvasBackground = '#121212'
    }
  } else {
    if (appState.canvasBackground === '#121212' || appState.canvasBackground === '#1a1b1e') {
      appState.canvasBackground = '#ffffff'
    }
  }
  clearRendererCache()
  scheduleSave()
  bumpRender()
}

function addElement(el: CanvasElement, recordHistory = true) {
  if (recordHistory) pushHistory()
  elements.value.push(el)
  scheduleSave()
  bumpRender()
}

function updateElementById(
  id: string,
  updater: (el: CanvasElement) => CanvasElement,
  recordHistory = false
) {
  const idx = elements.value.findIndex((e) => e.id === id)
  if (idx === -1) return
  if (recordHistory) pushHistory()
  const updated = updater(elements.value[idx])
  updated.version = (elements.value[idx].version || 0) + 1
  elements.value[idx] = updated
  scheduleSave()
  bumpRender()
}

function applyStyleToSelected(patch: Partial<CanvasElement>, recordHistory = true) {
  if (appState.selectedIds.length === 0) return
  if (recordHistory) pushHistory()
  const set = new Set(appState.selectedIds)
  for (let i = 0; i < elements.value.length; i++) {
    const el = elements.value[i]
    if (!set.has(el.id)) continue
    let next = { ...el, ...patch, version: (el.version || 0) + 1 } as CanvasElement
    if (next.type === 'text') {
      next = updateTextMetrics(next as TextElement)
    }
    elements.value[i] = next
  }
  elements.value = updateBoundArrows(elements.value, set)
  scheduleSave()
  bumpRender()
}

function expandSelectionWithGroups(ids: string[]): string[] {
  const groupSet = new Set<string>()
  for (const el of elements.value) {
    if (ids.includes(el.id) && el.groupIds.length > 0) {
      for (const gid of el.groupIds) groupSet.add(gid)
    }
  }
  if (groupSet.size === 0) return [...new Set(ids)]
  const result = new Set<string>(ids)
  for (const el of elements.value) {
    if (el.isDeleted) continue
    if (el.groupIds.some((g) => groupSet.has(g))) {
      result.add(el.id)
    }
  }
  return Array.from(result)
}

function selectElements(ids: string[], expandGroups = true) {
  appState.selectedIds = expandGroups ? expandSelectionWithGroups(ids) : [...new Set(ids)]
  bumpRender()
}

function selectAll() {
  appState.selectedIds = elements.value.filter((e) => !e.isDeleted).map((e) => e.id)
  if (appState.selectedIds.length > 0) appState.tool = 'selection'
  bumpRender()
}

function deleteSelected() {
  if (appState.selectedIds.length === 0) return
  pushHistory()
  const set = new Set(appState.selectedIds)
  elements.value = cleanDanglingBindings(elements.value.filter((e) => !set.has(e.id)))
  appState.selectedIds = []
  scheduleSave()
  bumpRender()
}

function remapClonedBindings(clones: CanvasElement[], idMap: Map<string, string>) {
  for (const c of clones) {
    if (c.type === 'arrow' || c.type === 'line') {
      if (c.startBinding) {
        const mapped = idMap.get(c.startBinding.elementId)
        c.startBinding = mapped ? { ...c.startBinding, elementId: mapped } : null
      }
      if (c.endBinding) {
        const mapped = idMap.get(c.endBinding.elementId)
        c.endBinding = mapped ? { ...c.endBinding, elementId: mapped } : null
      }
    }
  }
}

function duplicateSelected() {
  if (appState.selectedIds.length === 0) return
  pushHistory()
  const set = new Set(appState.selectedIds)
  const groupMap = new Map<string, string>()
  const idMap = new Map<string, string>()
  const clones: CanvasElement[] = []
  for (const el of elements.value) {
    if (!set.has(el.id) || el.isDeleted) continue
    const c = deepCloneElement(el)
    const newId = createId()
    idMap.set(el.id, newId)
    c.id = newId
    c.seed = createSeed()
    c.x += 20
    c.y += 20
    c.version = 1
    c.groupIds = el.groupIds.map((gid) => {
      if (!groupMap.has(gid)) groupMap.set(gid, createId())
      return groupMap.get(gid)!
    })
    clones.push(c)
  }
  remapClonedBindings(clones, idMap)
  elements.value.push(...clones)
  appState.selectedIds = clones.map((c) => c.id)
  scheduleSave()
  bumpRender()
}

function copySelected() {
  if (selectedElements.value.length === 0) return
  clipboard.value = cloneElements(selectedElements.value)
  showToast(
    selectedElements.value.length === 1
      ? 'Copied element'
      : `Copied ${selectedElements.value.length} elements`,
    'info',
    1500
  )
}

function cutSelected() {
  if (selectedElements.value.length === 0) return
  clipboard.value = cloneElements(selectedElements.value)
  deleteSelected()
  showToast('Cut to clipboard', 'info', 1500)
}

function pasteClipboard(offsetX = 24, offsetY = 24) {
  if (clipboard.value.length === 0) return
  pushHistory()
  const groupMap = new Map<string, string>()
  const idMap = new Map<string, string>()
  const pasted: CanvasElement[] = clipboard.value.map((el) => {
    const c = deepCloneElement(el)
    const newId = createId()
    idMap.set(el.id, newId)
    c.id = newId
    c.seed = createSeed()
    c.x += offsetX
    c.y += offsetY
    c.version = 1
    c.groupIds = el.groupIds.map((gid) => {
      if (!groupMap.has(gid)) groupMap.set(gid, createId())
      return groupMap.get(gid)!
    })
    return c
  })
  remapClonedBindings(pasted, idMap)
  // Bump clipboard offset so repeated pastes cascade nicely
  clipboard.value = clipboard.value.map((el) => ({ ...el, x: el.x + offsetX, y: el.y + offsetY }))
  elements.value.push(...pasted)
  appState.selectedIds = pasted.map((p) => p.id)
  appState.tool = 'selection'
  scheduleSave()
  bumpRender()
}

function groupSelected() {
  if (appState.selectedIds.length < 2) return
  pushHistory()
  const gid = createId()
  const set = new Set(appState.selectedIds)
  elements.value = elements.value.map((el) =>
    set.has(el.id) ? { ...el, groupIds: [...el.groupIds, gid] } : el
  )
  showToast('Elements grouped', 'info', 1500)
  scheduleSave()
  bumpRender()
}

function ungroupSelected() {
  if (appState.selectedIds.length === 0) return
  const hasGroup = selectedElements.value.some((e) => e.groupIds.length > 0)
  if (!hasGroup) return
  pushHistory()
  const set = new Set(appState.selectedIds)
  elements.value = elements.value.map((el) =>
    set.has(el.id) ? { ...el, groupIds: [] } : el
  )
  showToast('Elements ungrouped', 'info', 1500)
  scheduleSave()
  bumpRender()
}

function bringToFront() {
  if (appState.selectedIds.length === 0) return
  pushHistory()
  const set = new Set(appState.selectedIds)
  const rest = elements.value.filter((e) => !set.has(e.id))
  const sel = elements.value.filter((e) => set.has(e.id))
  elements.value = [...rest, ...sel]
  scheduleSave()
  bumpRender()
}

function sendToBack() {
  if (appState.selectedIds.length === 0) return
  pushHistory()
  const set = new Set(appState.selectedIds)
  const rest = elements.value.filter((e) => !set.has(e.id))
  const sel = elements.value.filter((e) => set.has(e.id))
  elements.value = [...sel, ...rest]
  scheduleSave()
  bumpRender()
}

function bringForward() {
  if (appState.selectedIds.length === 0) return
  pushHistory()
  const set = new Set(appState.selectedIds)
  const arr = [...elements.value]
  for (let i = arr.length - 2; i >= 0; i--) {
    if (set.has(arr[i].id) && !set.has(arr[i + 1].id)) {
      ;[arr[i], arr[i + 1]] = [arr[i + 1], arr[i]]
    }
  }
  elements.value = arr
  scheduleSave()
  bumpRender()
}

function sendBackward() {
  if (appState.selectedIds.length === 0) return
  pushHistory()
  const set = new Set(appState.selectedIds)
  const arr = [...elements.value]
  for (let i = 1; i < arr.length; i++) {
    if (set.has(arr[i].id) && !set.has(arr[i - 1].id)) {
      ;[arr[i], arr[i - 1]] = [arr[i - 1], arr[i]]
    }
  }
  elements.value = arr
  scheduleSave()
  bumpRender()
}

function flipSelected(axis: 'horizontal' | 'vertical') {
  if (selectedElements.value.length === 0) return
  const bounds = getCommonBounds(selectedElements.value)
  if (!bounds) return
  pushHistory()
  const cx = bounds.x + bounds.width / 2
  const cy = bounds.y + bounds.height / 2
  const set = new Set(appState.selectedIds)

  elements.value = elements.value.map((el) => {
    if (!set.has(el.id)) return el
    const next = deepCloneElement(el)
    if (axis === 'horizontal') {
      next.x = cx - (el.x - cx + el.width)
      if (next.angle) next.angle = -next.angle
      if (next.type === 'line' || next.type === 'arrow' || next.type === 'freedraw') {
        next.points = next.points.map((p) => ({ x: el.width - p.x, y: p.y }))
      }
    } else {
      next.y = cy - (el.y - cy + el.height)
      if (next.angle) next.angle = -next.angle
      if (next.type === 'line' || next.type === 'arrow' || next.type === 'freedraw') {
        next.points = next.points.map((p) => ({ x: p.x, y: el.height - p.y }))
      }
    }
    next.version = (el.version || 0) + 1
    return next
  })
  elements.value = updateBoundArrows(elements.value, set)
  scheduleSave()
  bumpRender()
}

function nudgeSelected(dx: number, dy: number) {
  if (appState.selectedIds.length === 0) return
  pushHistory()
  const set = new Set(appState.selectedIds)
  elements.value = elements.value.map((el) =>
    set.has(el.id) ? { ...el, x: el.x + dx, y: el.y + dy } : el
  )
  elements.value = updateBoundArrows(elements.value, set)
  scheduleSave()
  bumpRender()
}

function startEditingText(id: string) {
  const el = elements.value.find((e) => e.id === id && !e.isDeleted)
  if (!el) return
  if (el.type === 'text' || el.type === 'rectangle' || el.type === 'diamond' || el.type === 'ellipse') {
    appState.selectedIds = []
    appState.editingTextId = id
    bumpRender()
  }
}

function commitEditingText(newText?: string, switchToSelection = true) {
  const id = appState.editingTextId
  if (!id) return
  const idx = elements.value.findIndex((e) => e.id === id)
  appState.editingTextId = null
  if (idx === -1) {
    bumpRender()
    return
  }
  const el = elements.value[idx]
  if (el.type === 'rectangle' || el.type === 'diamond' || el.type === 'ellipse') {
    const shape = el as ShapeElement
    const finalText = (newText ?? shape.label ?? '').replace(/\r\n/g, '\n')
    elements.value[idx] = {
      ...shape,
      label: finalText.trim() ? finalText : undefined,
      labelFontSize: shape.labelFontSize ?? appState.currentFontSize,
      labelFontFamily: shape.labelFontFamily ?? appState.currentFontFamily,
      labelAlign: shape.labelAlign ?? 'center',
      version: (shape.version || 0) + 1,
    }
    elements.value = updateBoundArrows(elements.value, new Set([id]))
    appState.selectedIds = [id]
  } else if (el.type === 'text') {
    const textEl = el as TextElement
    const finalText = (newText ?? textEl.text).replace(/\r\n/g, '\n')
    if (!finalText.trim()) {
      elements.value.splice(idx, 1)
      elements.value = cleanDanglingBindings(elements.value)
      appState.selectedIds = appState.selectedIds.filter((s) => s !== id)
    } else {
      elements.value[idx] = updateTextMetrics({
        ...textEl,
        text: finalText,
        version: (textEl.version || 0) + 1,
      })
      elements.value = updateBoundArrows(elements.value, new Set([id]))
      appState.selectedIds = [id]
    }
  }
  if (switchToSelection && !appState.toolLocked && appState.tool === 'text') {
    appState.tool = 'selection'
  }
  scheduleSave()
  bumpRender()
}

function zoomBy(factor: number, centerX?: number, centerY?: number) {
  const oldZoom = appState.zoom
  const nextZoom = Math.min(5, Math.max(0.1, Number((oldZoom * factor).toFixed(3))))
  if (nextZoom === oldZoom) return
  const { width: vw, height: vh } = getViewportSize()
  const cx = centerX ?? vw / 2
  const cy = centerY ?? vh / 2
  const worldX = (cx - appState.scrollX) / oldZoom
  const worldY = (cy - appState.scrollY) / oldZoom
  appState.zoom = nextZoom
  appState.scrollX = cx - worldX * nextZoom
  appState.scrollY = cy - worldY * nextZoom
  bumpRender()
}

function setZoom(nextZoom: number, centerX?: number, centerY?: number) {
  zoomBy(nextZoom / appState.zoom, centerX, centerY)
}

function resetZoom() {
  setZoom(1)
}

function zoomToFit() {
  const bounds = getCommonBounds(activeElements.value)
  if (!bounds) {
    appState.zoom = 1
    appState.scrollX = 0
    appState.scrollY = 0
    bumpRender()
    return
  }
  const pad = 80
  const { width: vw, height: vh } = getViewportSize()
  const zx = (vw - pad * 2) / Math.max(bounds.width, 1)
  const zy = (vh - pad * 2) / Math.max(bounds.height, 1)
  const nextZoom = Math.min(2, Math.max(0.15, Math.min(zx, zy)))
  appState.zoom = nextZoom
  appState.scrollX = vw / 2 - (bounds.x + bounds.width / 2) * nextZoom
  appState.scrollY = vh / 2 - (bounds.y + bounds.height / 2) * nextZoom
  bumpRender()
}

function clearCanvas() {
  if (elements.value.length === 0) return
  pushHistory()
  elements.value = []
  appState.selectedIds = []
  appState.editingTextId = null
  appState.pendingErasedIds = []
  clearRendererCache()
  scheduleSave()
  bumpRender()
  showToast('Canvas cleared', 'info', 1800)
}

function replaceScene(nextElements: CanvasElement[], nextAppState?: Partial<AppState>) {
  pushHistory()
  clearRendererCache()
  elements.value = cloneElements(nextElements)
  appState.selectedIds = []
  appState.editingTextId = null
  if (nextAppState) {
    if (nextAppState.canvasBackground) appState.canvasBackground = nextAppState.canvasBackground
    if (typeof nextAppState.showGrid === 'boolean') appState.showGrid = nextAppState.showGrid
    if (nextAppState.theme) appState.theme = nextAppState.theme
    if (typeof nextAppState.gridSize === 'number') appState.gridSize = nextAppState.gridSize
  }
  scheduleSave()
  zoomToFit()
  showToast(`Loaded ${nextElements.length} elements`, 'success', 2000)
}

async function insertImageFile(file: File, worldX?: number, worldY?: number) {
  try {
    const dataUrl = await readFileAsDataUrl(file)
    const { width, height } = await loadImageDimensions(dataUrl)
    const maxDim = 480
    const scale = Math.min(1, maxDim / Math.max(width, height, 1))
    const w = Math.max(20, Math.round(width * scale))
    const h = Math.max(20, Math.round(height * scale))
    const { width: vw, height: vh } = getViewportSize()
    const cx = worldX ?? (vw / 2 - appState.scrollX) / appState.zoom
    const cy = worldY ?? (vh / 2 - appState.scrollY) / appState.zoom

    const imgEl: ImageElement = {
      id: createId(),
      type: 'image',
      x: cx - w / 2,
      y: cy - h / 2,
      width: w,
      height: h,
      angle: 0,
      strokeColor: 'transparent',
      backgroundColor: 'transparent',
      fillStyle: 'solid',
      strokeWidth: 0,
      strokeStyle: 'solid',
      roughness: 0,
      roundness: 'sharp',
      opacity: 100,
      seed: createSeed(),
      groupIds: [],
      isDeleted: false,
      version: 1,
      dataUrl,
      naturalWidth: width,
      naturalHeight: height,
      fileName: file.name,
    }

    addElement(imgEl, true)
    appState.selectedIds = [imgEl.id]
    appState.tool = 'selection'
    showToast('Image added', 'success', 1600)
  } catch (err) {
    showToast(err instanceof Error ? err.message : 'Could not insert image', 'error')
  }
}

export function useCanvasStore() {
  initStore()
  return {
    elements,
    activeElements,
    selectedElements,
    appState,
    renderVersion,
    toasts,
    canUndo,
    canRedo,
    bumpRender,
    showToast,
    pushHistory,
    createSnapshot,
    undo,
    redo,
    setTool,
    toggleToolLock,
    enterPresentationMode,
    exitPresentationMode,
    togglePresentationMode,
    setTheme,
    addElement,
    updateElementById,
    applyStyleToSelected,
    selectElements,
    selectAll,
    deleteSelected,
    duplicateSelected,
    copySelected,
    cutSelected,
    pasteClipboard,
    groupSelected,
    ungroupSelected,
    bringToFront,
    sendToBack,
    bringForward,
    sendBackward,
    flipSelected,
    nudgeSelected,
    startEditingText,
    commitEditingText,
    zoomBy,
    setZoom,
    resetZoom,
    zoomToFit,
    clearCanvas,
    replaceScene,
    insertImageFile,
    scheduleSave,
    saveLocally,
    configureStorage,
    setViewportSize,
  }
}
