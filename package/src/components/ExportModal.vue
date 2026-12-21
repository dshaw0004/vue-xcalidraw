<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { ClipboardCopy, Download, X } from 'lucide-vue-next'
import { useCanvasStore } from '../composables/useCanvasStore'
import { exportToSvgString, renderExportCanvas } from '../utils/renderer'
import { downloadBlob } from '../utils/storage'

const emit = defineEmits<{
  close: []
}>()

const store = useCanvasStore()
const { appState } = store

const withBackground = ref(true)
const scale = ref(2)
const padding = ref(24)
const previewUrl = ref('')

function buildPreview() {
  const canvas = renderExportCanvas(store.elements.value, {
    background: withBackground.value ? appState.canvasBackground : null,
    padding: padding.value,
    scale: 1,
    theme: appState.theme,
  })
  previewUrl.value = canvas.toDataURL('image/png')
}

watch([withBackground, padding], () => buildPreview())

onMounted(() => buildPreview())

function exportPng() {
  const canvas = renderExportCanvas(store.elements.value, {
    background: withBackground.value ? appState.canvasBackground : null,
    padding: padding.value,
    scale: scale.value,
    theme: appState.theme,
  })
  canvas.toBlob((blob) => {
    if (!blob) return
    downloadBlob(blob, 'vue-xcalidraw.png')
    store.showToast('Exported PNG', 'success')
  }, 'image/png')
}

function exportSvg() {
  const svg = exportToSvgString(store.elements.value, {
    background: withBackground.value ? appState.canvasBackground : null,
    padding: padding.value,
    theme: appState.theme,
  })
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
  downloadBlob(blob, 'vue-xcalidraw.svg')
  store.showToast('Exported SVG', 'success')
}

async function copyPngToClipboard() {
  const canvas = renderExportCanvas(store.elements.value, {
    background: withBackground.value ? appState.canvasBackground : null,
    padding: padding.value,
    scale: scale.value,
    theme: appState.theme,
  })
  try {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('Could not generate image')
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
    store.showToast('Copied PNG to clipboard', 'success')
  } catch {
    store.showToast('Clipboard copy unavailable in this browser', 'error')
  }
}
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('close')">
    <div class="modal-card island" role="dialog" aria-modal="true" aria-labelledby="export-title">
      <div class="modal-header">
        <h2 id="export-title">Export image</h2>
        <button class="icon-btn sm" aria-label="Close" @click="emit('close')">
          <X :size="17" />
        </button>
      </div>

      <div class="preview-box" :class="{ checkerboard: !withBackground }">
        <img v-if="previewUrl" :src="previewUrl" alt="Export preview" />
      </div>

      <div class="options-grid">
        <label class="toggle-row">
          <input v-model="withBackground" type="checkbox" />
          <span>Background</span>
        </label>

        <div class="scale-row">
          <span class="opt-label">Scale</span>
          <button
            v-for="s in [1, 2, 3]"
            :key="s"
            class="pill-btn"
            :class="{ active: scale === s }"
            @click="scale = s"
          >
            {{ s }}x
          </button>
        </div>
      </div>

      <div class="modal-actions">
        <button class="btn primary" @click="exportPng">
          <Download :size="15" />
          <span>PNG</span>
        </button>
        <button class="btn secondary" @click="exportSvg">
          <Download :size="15" />
          <span>SVG</span>
        </button>
        <button class="btn ghost" @click="copyPngToClipboard">
          <ClipboardCopy :size="15" />
          <span>Copy PNG</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.modal-backdrop {
  position: absolute;
  inset: 0;
  z-index: 100;
  background: var(--backdrop-bg);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.modal-card {
  width: 100%;
  max-width: 560px;
  padding: 20px;
  box-shadow: var(--shadow-lg);
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}

.modal-header h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.preview-box {
  width: 100%;
  height: 250px;
  border-radius: 9px;
  border: 1px solid var(--surface-border);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  padding: 12px;
  background: var(--surface-subtle);
}

.preview-box.checkerboard {
  background-image: linear-gradient(45deg, rgba(128, 128, 128, 0.16) 25%, transparent 25%),
    linear-gradient(-45deg, rgba(128, 128, 128, 0.16) 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, rgba(128, 128, 128, 0.16) 75%),
    linear-gradient(-45deg, transparent 75%, rgba(128, 128, 128, 0.16) 75%);
  background-size: 16px 16px;
  background-position: 0 0, 0 8px, 8px -8px, -8px 0;
}

.preview-box img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  border-radius: 4px;
}

.options-grid {
  margin-top: 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.toggle-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  cursor: pointer;
}

.toggle-row input {
  accent-color: var(--color-primary);
  width: 15px;
  height: 15px;
}

.scale-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.opt-label {
  font-size: 12.5px;
  color: var(--text-secondary);
  margin-right: 4px;
}

.pill-btn {
  padding: 4px 10px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  background: var(--surface-subtle);
  color: var(--text-primary);
}

.pill-btn.active {
  background: var(--surface-active);
  color: var(--color-primary-soft-text);
}

.modal-actions {
  margin-top: 18px;
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.btn {
  flex: 1;
  min-width: 110px;
  height: 38px;
  border-radius: 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  font-size: 13px;
  font-weight: 500;
  transition: background-color 0.14s ease, transform 0.08s ease;
}

.btn.primary {
  background: var(--color-primary);
  color: #fff;
}

.btn.primary:hover {
  background: var(--color-primary-hover);
}

.btn.secondary {
  background: var(--color-primary-soft);
  color: var(--color-primary-soft-text);
}

.btn.secondary:hover {
  filter: brightness(0.96);
}

.btn.ghost {
  background: var(--surface-subtle);
  color: var(--text-primary);
}

.btn.ghost:hover {
  background: var(--surface-hover);
}
</style>
