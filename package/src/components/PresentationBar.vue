<script setup lang="ts">
import { computed } from 'vue'
import { Download, LogOut, Maximize2, Minus, Plus } from 'lucide-vue-next'
import { useCanvasStore } from '../composables/useCanvasStore'

const emit = defineEmits<{
  openExport: []
}>()

const store = useCanvasStore()
const { appState } = store

const zoomPercent = computed(() => `${Math.round(appState.zoom * 100)}%`)
</script>

<template>
  <div class="presentation-bar island" role="toolbar" aria-label="Presentation controls">
    <button
      class="present-btn exit-btn"
      title="Exit presentation mode (Esc)"
      aria-label="Exit presentation mode"
      @click="store.exitPresentationMode()"
    >
      <LogOut :size="15" />
      <span>Exit presentation</span>
    </button>

    <div class="divider-v" />

    <div class="zoom-group">
      <button
        class="icon-btn sm"
        title="Zoom out (Ctrl+-)"
        aria-label="Zoom out"
        @click="store.zoomBy(1 / 1.15)"
      >
        <Minus :size="16" />
      </button>
      <button
        class="zoom-readout"
        title="Reset zoom to 100% (Ctrl+0)"
        @click="store.resetZoom()"
      >
        {{ zoomPercent }}
      </button>
      <button
        class="icon-btn sm"
        title="Zoom in (Ctrl++)"
        aria-label="Zoom in"
        @click="store.zoomBy(1.15)"
      >
        <Plus :size="16" />
      </button>
      <button
        class="icon-btn sm"
        title="Zoom to fit (Shift+1)"
        aria-label="Zoom to fit"
        @click="store.zoomToFit()"
      >
        <Maximize2 :size="15" />
      </button>
    </div>

    <div class="divider-v" />

    <button
      class="present-btn export-btn"
      title="Export diagram (Ctrl+E)"
      aria-label="Export diagram"
      @click="emit('openExport')"
    >
      <Download :size="15" />
      <span>Export</span>
    </button>
  </div>
</template>

<style scoped>
.presentation-bar {
  position: absolute;
  bottom: 18px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 40;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 6px;
}

.zoom-group {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.icon-btn.sm {
  width: 32px;
  height: 32px;
}

.zoom-readout {
  min-width: 52px;
  height: 32px;
  padding: 0 6px;
  font-size: 12.5px;
  font-weight: 500;
  border-radius: 7px;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
  transition: background-color 0.14s ease;
}

.zoom-readout:hover {
  background: var(--surface-hover);
}

.present-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 11px;
  border-radius: 7px;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--text-primary);
  transition: background-color 0.14s ease, color 0.14s ease;
}

.present-btn:hover {
  background: var(--surface-hover);
}

.export-btn {
  background: var(--color-primary);
  color: #fff;
}

.export-btn:hover {
  background: var(--color-primary-hover);
}

@media (max-width: 520px) {
  .presentation-bar {
    bottom: 12px;
    padding: 4px;
  }

  .present-btn span {
    display: none;
  }

  .present-btn {
    padding: 0 9px;
  }
}
</style>
