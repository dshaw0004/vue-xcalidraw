<script setup lang="ts">
import { X } from 'lucide-vue-next'

const emit = defineEmits<{
  close: []
}>()

const sections = [
  {
    title: 'Tools',
    items: [
      ['Selection', 'V / 1'],
      ['Hand (pan)', 'H'],
      ['Rectangle', 'R / 2'],
      ['Diamond', 'D / 3'],
      ['Ellipse', 'O / 4'],
      ['Arrow', 'A / 5'],
      ['Line', 'L / 6'],
      ['Draw', 'P / 7'],
      ['Text', 'T / 8'],
      ['Eraser', 'E / 0'],
      ['Keep tool active', 'Q'],
    ],
  },
  {
    title: 'Editing',
    items: [
      ['Undo', 'Ctrl + Z'],
      ['Redo', 'Ctrl + Shift + Z'],
      ['Select all', 'Ctrl + A'],
      ['Copy / Cut / Paste', 'Ctrl + C / X / V'],
      ['Duplicate', 'Ctrl + D'],
      ['Delete', 'Del / Backspace'],
      ['Group / Ungroup', 'Ctrl + G / Shift+G'],
      ['Bring forward / front', 'Ctrl + ] / Shift+]'],
      ['Send backward / back', 'Ctrl + [ / Shift+['],
      ['Nudge element', 'Arrow keys'],
      ['Nudge 10px', 'Shift + Arrows'],
    ],
  },
  {
    title: 'View & Canvas',
    items: [
      ['Pan canvas', 'Space + Drag'],
      ['Presentation mode', 'Alt + P'],
      ['Edit text in shape', 'Enter / Dbl-click'],
      ['Zoom in / out', 'Ctrl + Scroll / ±'],
      ['Reset zoom (100%)', 'Ctrl + 0'],
      ['Zoom to fit', 'Shift + 1'],
      ['Open / Save JSON', 'Ctrl + O / Ctrl + S'],
      ['Export image', 'Ctrl + E'],
      ['Square / 45° snap', 'Shift while drawing'],
      ['Draw from center', 'Alt while drawing'],
    ],
  },
]
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('close')">
    <div class="modal-card island" role="dialog" aria-modal="true" aria-labelledby="shortcuts-title">
      <div class="modal-header">
        <h2 id="shortcuts-title">Keyboard shortcuts</h2>
        <button class="icon-btn sm" aria-label="Close" @click="emit('close')">
          <X :size="17" />
        </button>
      </div>

      <div class="shortcuts-grid">
        <div v-for="sec in sections" :key="sec.title" class="shortcut-section">
          <h3>{{ sec.title }}</h3>
          <div v-for="[label, key] in sec.items" :key="label" class="shortcut-row">
            <span class="label">{{ label }}</span>
            <span class="kbd">{{ key }}</span>
          </div>
        </div>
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
  max-width: 720px;
  max-height: 85vh;
  overflow-y: auto;
  padding: 22px;
  box-shadow: var(--shadow-lg);
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.modal-header h2 {
  margin: 0;
  font-size: 17px;
  font-weight: 600;
}

.shortcuts-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 20px;
}

.shortcut-section h3 {
  margin: 0 0 10px;
  font-size: 12px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--color-primary);
}

.shortcut-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 5px 0;
  border-bottom: 1px solid var(--surface-border);
  font-size: 12.5px;
}

.shortcut-row:last-child {
  border-bottom: none;
}

.label {
  color: var(--text-primary);
}
</style>
