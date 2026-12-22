<script setup lang="ts">
import { computed } from 'vue'
import { Download, HelpCircle, Maximize2, Minus, Plus, Presentation, Redo2, Undo2 } from 'lucide-vue-next'
import { useCanvasStore } from '../composables/useCanvasStore'

const emit = defineEmits<{
  openExport: []
  openShortcuts: []
  enterPresentation: []
}>()

const store = useCanvasStore()
const { appState } = store

const zoomPercent = computed(() => `${Math.round(appState.zoom * 100)}%`)
</script>

<template>
  <!-- Top-right quick actions -->
  <div class="top-right">
    <button
      class="present-cta island"
      title="Enter presentation mode (Alt+P)"
      aria-label="Enter presentation mode"
      @click="emit('enterPresentation')"
    >
      <Presentation :size="15" />
      <span>Present</span>
    </button>
    <button class="export-cta island" title="Export image (Ctrl+E)" @click="emit('openExport')">
      <Download :size="15" />
      <span>Export</span>
    </button>
  </div>

  <!-- Bottom-left zoom & history -->
  <div class="bottom-left">
    <div class="control-group island">
      <button class="icon-btn sm" title="Zoom out (Ctrl+-)" @click="store.zoomBy(1 / 1.15)">
        <Minus :size="15" />
      </button>
      <button class="zoom-readout" title="Reset zoom (Ctrl+0)" @click="store.resetZoom()">
        {{ zoomPercent }}
      </button>
      <button class="icon-btn sm" title="Zoom in (Ctrl++)" @click="store.zoomBy(1.15)">
        <Plus :size="15" />
      </button>
      <div class="divider-v" style="height: 18px" />
      <button class="icon-btn sm" title="Zoom to fit (Shift+1)" @click="store.zoomToFit()">
        <Maximize2 :size="14" />
      </button>
    </div>

    <div class="control-group island">
      <button
        class="icon-btn sm"
        :disabled="!store.canUndo.value"
        title="Undo (Ctrl+Z)"
        @click="store.undo()"
      >
        <Undo2 :size="15" />
      </button>
      <button
        class="icon-btn sm"
        :disabled="!store.canRedo.value"
        title="Redo (Ctrl+Shift+Z)"
        @click="store.redo()"
      >
        <Redo2 :size="15" />
      </button>
    </div>
  </div>

  <!-- Bottom-right help button -->
  <div class="bottom-right">
    <button
      class="icon-btn island help-btn"
      title="Keyboard shortcuts (?)"
      aria-label="Keyboard shortcuts"
      @click="emit('openShortcuts')"
    >
      <HelpCircle :size="17" />
    </button>
  </div>
</template>

<style scoped>
.top-right {
  position: absolute;
  top: 14px;
  right: 14px;
  z-index: 30;
  display: flex;
  align-items: center;
  gap: 8px;
}

.present-cta {
  height: 38px;
  padding: 0 12px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 500;
  color: var(--text-primary);
  transition: background-color 0.14s ease, color 0.14s ease, transform 0.08s ease;
}

.present-cta:hover {
  background: var(--surface-hover);
  color: var(--color-primary-soft-text);
}

.present-cta:active {
  transform: scale(0.97);
}

@media (max-width: 1024px) {
  .present-cta span,
  .export-cta span {
    display: none;
  }

  .present-cta,
  .export-cta {
    width: 38px;
    padding: 0;
    justify-content: center;
  }
}

.export-cta {
  height: 38px;
  padding: 0 14px;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
  font-weight: 500;
  color: #ffffff;
  background: var(--color-primary);
  box-shadow: 0 4px 14px rgba(105, 101, 219, 0.35);
  transition: background-color 0.14s ease, transform 0.08s ease;
}

.export-cta:hover {
  background: var(--color-primary-hover);
}

.export-cta:active {
  transform: scale(0.97);
}

.bottom-left {
  position: absolute;
  bottom: 14px;
  left: 14px;
  z-index: 30;
  display: flex;
  align-items: center;
  gap: 8px;
}

.control-group {
  display: flex;
  align-items: center;
  padding: 3px;
  gap: 1px;
}

.icon-btn.sm {
  width: 30px;
  height: 30px;
  border-radius: 7px;
}

.zoom-readout {
  min-width: 48px;
  height: 30px;
  padding: 0 6px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: var(--text-primary);
  transition: background-color 0.12s ease;
}

.zoom-readout:hover {
  background: var(--surface-hover);
}

.bottom-right {
  position: absolute;
  bottom: 14px;
  right: 14px;
  z-index: 30;
}

.help-btn {
  width: 36px;
  height: 36px;
}

@media (max-width: 520px) {
  .export-cta span {
    display: none;
  }
  .export-cta {
    padding: 0 11px;
  }
}
</style>
