<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type CSSProperties } from 'vue'
import { useCanvasStore } from '../composables/useCanvasStore'
import { useCanvasInteraction } from '../composables/useCanvasInteraction'
import { renderScene, setOnImageLoad } from '../utils/renderer'
import { FONT_FAMILY_MAP, resolveStrokeColor } from '../types/canvas'
import type { CanvasElement, ShapeElement, TextElement } from '../types/canvas'
import {
  getShapeLabelInnerRect,
  screenToWorld,
  updateTextMetrics,
  wrapTextLines,
} from '../utils/geometry'
import { updateBoundArrows } from '../utils/binding'
import { parseSceneJson } from '../utils/storage'

const store = useCanvasStore()
const { appState, elements, renderVersion } = store

const containerRef = ref<HTMLDivElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const textareaRef = ref<HTMLTextAreaElement | null>(null)
const isDragOver = ref(false)
const editingDraft = ref('')
let textOpenedAt = 0

const interaction = useCanvasInteraction(() => canvasRef.value)

let rafId: number | null = null
let resizeObserver: ResizeObserver | null = null
let viewWidth = typeof window !== 'undefined' ? window.innerWidth : 800
let viewHeight = typeof window !== 'undefined' ? window.innerHeight : 600

function scheduleRender() {
  if (rafId !== null) return
  rafId = requestAnimationFrame(() => {
    rafId = null
    const canvas = canvasRef.value
    if (!canvas) return
    renderScene(canvas, elements.value, appState, viewWidth, viewHeight)
  })
}

watch(renderVersion, () => scheduleRender())

watch(
  () => [appState.tool, appState.presentationMode],
  () => interaction.updateIdleCursor()
)

const editingElement = computed<CanvasElement | null>(() => {
  if (!appState.editingTextId) return null
  return elements.value.find((e) => e.id === appState.editingTextId && !e.isDeleted) ?? null
})

const isEditingShape = computed(() => {
  const el = editingElement.value
  return (
    el !== null &&
    (el.type === 'rectangle' || el.type === 'diamond' || el.type === 'ellipse')
  )
})

watch(
  () => appState.editingTextId,
  async (id) => {
    if (!id) return
    const el = elements.value.find((e) => e.id === id && !e.isDeleted)
    if (!el) return
    if (el.type === 'text') {
      editingDraft.value = el.text
    } else if (el.type === 'rectangle' || el.type === 'diamond' || el.type === 'ellipse') {
      editingDraft.value = el.label ?? ''
      if (!el.labelFontSize) el.labelFontSize = appState.currentFontSize
      if (!el.labelFontFamily) el.labelFontFamily = appState.currentFontFamily
      if (!el.labelAlign) el.labelAlign = 'center'
    }
    textOpenedAt = performance.now()
    await nextTick()
    if (textareaRef.value) {
      textareaRef.value.focus()
      if (editingDraft.value) {
        textareaRef.value.select()
      }
    }
    // Safety re-focus on next animation frame in case the click's pointerup stole focus
    requestAnimationFrame(() => {
      if (appState.editingTextId === id && textareaRef.value && document.activeElement !== textareaRef.value) {
        textareaRef.value.focus()
      }
    })
  }
)

const textareaStyle = computed<CSSProperties>(() => {
  const el = editingElement.value
  if (!el) return {}

  if (el.type === 'rectangle' || el.type === 'diamond' || el.type === 'ellipse') {
    const inner = getShapeLabelInnerRect(el)
    const fontSize = (el.labelFontSize ?? appState.currentFontSize) * appState.zoom
    const fontFamily = el.labelFontFamily ?? appState.currentFontFamily
    const align = el.labelAlign ?? 'center'
    const lineHeight = 1.25
    const lines = wrapTextLines(editingDraft.value || ' ', inner.width, el.labelFontSize ?? appState.currentFontSize, fontFamily)
    const textH = lines.length * (el.labelFontSize ?? appState.currentFontSize) * lineHeight
    const localY = inner.y + (inner.height - textH) / 2
    const cx = el.x + el.width / 2
    const cy = el.y + el.height / 2
    const screenCx = cx * appState.zoom + appState.scrollX
    const screenCy = cy * appState.zoom + appState.scrollY
    const w = Math.max(40, inner.width * appState.zoom)
    const h = Math.max(fontSize * lineHeight + 8, textH * appState.zoom + 8)
    const topOffset = (localY - el.height / 2) * appState.zoom
    return {
      left: `${screenCx - w / 2}px`,
      top: `${screenCy + topOffset - 2}px`,
      width: `${w}px`,
      height: `${h}px`,
      fontSize: `${fontSize}px`,
      fontFamily: FONT_FAMILY_MAP[fontFamily],
      lineHeight: String(lineHeight),
      color: resolveStrokeColor(el.strokeColor, appState.theme),
      textAlign: align,
      whiteSpace: 'pre-wrap',
      wordBreak: 'break-word',
      opacity: el.opacity / 100,
      transform: el.angle ? `rotate(${el.angle}rad)` : 'none',
      transformOrigin: `50% ${-topOffset}px`,
    }
  }

  const textEl = el as TextElement
  const left = textEl.x * appState.zoom + appState.scrollX
  const top = textEl.y * appState.zoom + appState.scrollY
  const fontSize = textEl.fontSize * appState.zoom
  const minW = Math.max(60, textEl.width * appState.zoom + 24)
  const minH = Math.max(fontSize * textEl.lineHeight + 8, textEl.height * appState.zoom + 8)
  return {
    left: `${left}px`,
    top: `${top}px`,
    fontSize: `${fontSize}px`,
    fontFamily: FONT_FAMILY_MAP[textEl.fontFamily],
    lineHeight: String(textEl.lineHeight),
    color: resolveStrokeColor(textEl.strokeColor, appState.theme),
    textAlign: textEl.textAlign,
    whiteSpace: 'pre',
    minWidth: `${minW}px`,
    minHeight: `${minH}px`,
    opacity: textEl.opacity / 100,
    transform: textEl.angle ? `rotate(${textEl.angle}rad)` : 'none',
    transformOrigin: 'top left',
  }
})

function onTextareaInput() {
  const el = editingElement.value
  if (!el) return

  if (el.type === 'rectangle' || el.type === 'diamond' || el.type === 'ellipse') {
    const shape = el as ShapeElement
    shape.label = editingDraft.value
    const fontSize = shape.labelFontSize ?? appState.currentFontSize
    const fontFamily = shape.labelFontFamily ?? appState.currentFontFamily
    const inner = getShapeLabelInnerRect(shape)
    const lines = wrapTextLines(editingDraft.value || ' ', inner.width, fontSize, fontFamily)
    const neededInnerH = lines.length * fontSize * 1.25 + 16
    const factor = shape.type === 'diamond' ? 0.56 : shape.type === 'ellipse' ? 0.72 : 1
    const padAdd = shape.type === 'rectangle' ? 20 : 0
    const neededTotalH = neededInnerH / factor + padAdd
    if (neededTotalH > shape.height) {
      shape.height = Math.ceil(neededTotalH)
      shape.version = (shape.version || 0) + 1
      elements.value = updateBoundArrows(elements.value, new Set([shape.id]))
      store.bumpRender()
    }
    return
  }

  const textEl = el as TextElement
  const updated = updateTextMetrics({ ...textEl, text: editingDraft.value || ' ' })
  textEl.text = editingDraft.value
  textEl.width = updated.width
  textEl.height = updated.height
  elements.value = updateBoundArrows(elements.value, new Set([textEl.id]))
  store.bumpRender()
  if (textareaRef.value) {
    textareaRef.value.style.width = `${Math.max(60, updated.width * appState.zoom + 24)}px`
    textareaRef.value.style.height = `${Math.max(
      textEl.fontSize * textEl.lineHeight * appState.zoom + 8,
      updated.height * appState.zoom + 8
    )}px`
  }
}

function onTextareaKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    store.commitEditingText(editingDraft.value, true)
  } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault()
    store.commitEditingText(editingDraft.value, true)
  }
  e.stopPropagation()
}

function onTextareaBlur() {
  if (!appState.editingTextId) return
  // Ignore spurious blur fired during the very click that opened the editor
  if (performance.now() - textOpenedAt < 180) {
    requestAnimationFrame(() => {
      if (appState.editingTextId && textareaRef.value) {
        textareaRef.value.focus()
      }
    })
    return
  }
  store.commitEditingText(editingDraft.value, true)
}

function onDragOver(e: DragEvent) {
  if (appState.presentationMode) return
  e.preventDefault()
  isDragOver.value = true
}

function onDragLeave(e: DragEvent) {
  if (e.currentTarget === containerRef.value && !containerRef.value?.contains(e.relatedTarget as Node)) {
    isDragOver.value = false
  }
}

async function onDrop(e: DragEvent) {
  if (appState.presentationMode) return
  e.preventDefault()
  isDragOver.value = false
  const file = e.dataTransfer?.files?.[0]
  if (!file) return

  const canvas = canvasRef.value
  if (file.type.startsWith('image/') && canvas) {
    const rect = canvas.getBoundingClientRect()
    const world = screenToWorld(e.clientX, e.clientY, rect, appState.scrollX, appState.scrollY, appState.zoom)
    await store.insertImageFile(file, world.x, world.y)
    return
  }

  if (file.name.endsWith('.json') || file.name.endsWith('.vue-xcalidraw') || file.name.endsWith('.vuecalidraw') || file.name.endsWith('.excalidraw')) {
    try {
      const text = await file.text()
      const parsed = parseSceneJson(text)
      store.replaceScene(parsed.elements, parsed.appState)
    } catch (err) {
      store.showToast(err instanceof Error ? err.message : 'Failed to open file', 'error')
    }
  }
}

onMounted(() => {
  setOnImageLoad(() => scheduleRender())
  const container = containerRef.value
  if (container) {
    const rect = container.getBoundingClientRect()
    viewWidth = rect.width || window.innerWidth
    viewHeight = rect.height || window.innerHeight
    store.setViewportSize(viewWidth, viewHeight)
    resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        viewWidth = entry.contentRect.width
        viewHeight = entry.contentRect.height
        store.setViewportSize(viewWidth, viewHeight)
        scheduleRender()
      }
    })
    resizeObserver.observe(container)
  }
  scheduleRender()
})

onBeforeUnmount(() => {
  if (rafId !== null) cancelAnimationFrame(rafId)
  resizeObserver?.disconnect()
})

defineExpose({
  setSpacePressed: interaction.setSpacePressed,
})
</script>

<template>
  <div
    ref="containerRef"
    class="canvas-stage"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDrop"
  >
    <canvas
      ref="canvasRef"
      class="canvas-el"
      :style="{ cursor: interaction.cursor.value }"
      @pointerdown="interaction.onPointerDown"
      @pointermove="interaction.onPointerMove"
      @pointerup="interaction.onPointerUp"
      @pointercancel="interaction.onPointerUp"
      @dblclick="interaction.onDoubleClick"
      @wheel="interaction.onWheel"
      @contextmenu.prevent
    />

    <textarea
      v-if="editingElement"
      ref="textareaRef"
      v-model="editingDraft"
      class="text-editor-overlay"
      :class="{ 'is-shape-label': isEditingShape }"
      :style="textareaStyle"
      spellcheck="false"
      @input="onTextareaInput"
      @keydown="onTextareaKeyDown"
      @keyup.stop
      @keypress.stop
      @pointerdown.stop
      @mousedown.stop
      @blur="onTextareaBlur"
    />

    <!-- Subtle empty canvas hint -->
    <div v-if="store.activeElements.value.length === 0 && !editingElement" class="empty-hint">
      <div class="empty-brand">Vue Xcalidraw</div>
      <template v-if="appState.presentationMode">
        <div class="empty-sub subtle">Nothing to present yet. Exit presentation mode to draw.</div>
      </template>
      <template v-else>
        <div class="empty-sub">
          Pick a tool above to start sketching, or press <span class="kbd">R</span> for a rectangle,
          <span class="kbd">P</span> to draw, <span class="kbd">T</span> for text.
        </div>
        <div class="empty-sub subtle">Drag &amp; drop images or JSON files right onto the canvas.</div>
      </template>
    </div>

    <div v-if="isDragOver" class="drop-overlay">
      <div class="drop-card">Drop image or scene file (.json) to load</div>
    </div>
  </div>
</template>

<style scoped>
.canvas-stage {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  touch-action: none;
}

.canvas-el {
  display: block;
  width: 100%;
  height: 100%;
  touch-action: none;
}

.text-editor-overlay {
  position: absolute;
  z-index: 25;
  background: transparent;
  border: 1px dashed var(--color-primary);
  border-radius: 3px;
  outline: none;
  resize: none;
  overflow: hidden;
  padding: 2px 4px;
  margin: 0;
  white-space: pre;
  caret-color: var(--color-primary);
  user-select: text;
  -webkit-user-select: text;
  pointer-events: auto;
}

.text-editor-overlay.is-shape-label {
  border-color: rgba(105, 101, 219, 0.5);
  background: transparent;
}

.empty-hint {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  text-align: center;
  pointer-events: none;
  max-width: 440px;
  padding: 0 24px;
}

.empty-brand {
  font-family: 'Patrick Hand', 'Architects Daughter', cursive;
  font-size: 42px;
  color: var(--color-primary);
  opacity: 0.45;
  letter-spacing: 0.5px;
  margin-bottom: 6px;
}

.empty-sub {
  font-size: 13.5px;
  color: var(--text-secondary);
  opacity: 0.72;
  line-height: 1.6;
}

.empty-sub.subtle {
  font-size: 12px;
  color: var(--text-muted);
  margin-top: 6px;
}

.drop-overlay {
  position: absolute;
  inset: 0;
  z-index: 60;
  background: rgba(105, 101, 219, 0.14);
  border: 3px dashed var(--color-primary);
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}

.drop-card {
  background: var(--surface-bg);
  color: var(--text-primary);
  padding: 18px 28px;
  border-radius: 12px;
  box-shadow: var(--shadow-lg);
  font-size: 15px;
  font-weight: 500;
}
</style>
