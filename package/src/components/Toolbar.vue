<script setup lang="ts">
import {
  ArrowRight,
  Circle,
  Diamond,
  Eraser,
  Hand,
  Image as ImageIcon,
  Lock,
  Minus,
  MousePointer2,
  Pencil,
  Square,
  Type,
  Unlock,
} from 'lucide-vue-next'
import type { ToolType } from '../types/canvas'
import { useCanvasStore } from '../composables/useCanvasStore'

const emit = defineEmits<{
  pickImage: []
}>()

const store = useCanvasStore()
const { appState } = store

interface ToolItem {
  id: ToolType
  label: string
  shortcut: string
  icon: any
}

const tools: ToolItem[] = [
  { id: 'hand', label: 'Hand (panning tool)', shortcut: 'H', icon: Hand },
  { id: 'selection', label: 'Selection', shortcut: '1', icon: MousePointer2 },
  { id: 'rectangle', label: 'Rectangle', shortcut: '2', icon: Square },
  { id: 'diamond', label: 'Diamond', shortcut: '3', icon: Diamond },
  { id: 'ellipse', label: 'Ellipse', shortcut: '4', icon: Circle },
  { id: 'arrow', label: 'Arrow', shortcut: '5', icon: ArrowRight },
  { id: 'line', label: 'Line', shortcut: '6', icon: Minus },
  { id: 'freedraw', label: 'Draw', shortcut: '7', icon: Pencil },
  { id: 'text', label: 'Text', shortcut: '8', icon: Type },
  { id: 'image', label: 'Insert image', shortcut: '9', icon: ImageIcon },
  { id: 'eraser', label: 'Eraser', shortcut: '0', icon: Eraser },
]

function selectTool(tool: ToolType) {
  if (tool === 'image') {
    emit('pickImage')
    return
  }
  store.setTool(tool)
}
</script>

<template>
  <nav class="toolbar island" aria-label="Drawing tools">
    <button
      class="icon-btn lock-btn"
      :class="{ active: appState.toolLocked }"
      :title="appState.toolLocked ? 'Unlock active tool (Q)' : 'Keep selected tool active after drawing (Q)'"
      @click="store.toggleToolLock()"
    >
      <Lock v-if="appState.toolLocked" :size="16" />
      <Unlock v-else :size="16" />
    </button>

    <div class="divider-v" />

    <button
      v-for="t in tools"
      :key="t.id"
      class="icon-btn tool-btn"
      :class="{ active: appState.tool === t.id }"
      :title="`${t.label} (${t.shortcut})`"
      :aria-pressed="appState.tool === t.id"
      @click="selectTool(t.id)"
    >
      <component :is="t.icon" :size="18" :stroke-width="1.9" />
      <span class="shortcut">{{ t.shortcut }}</span>
    </button>
  </nav>
</template>

<style scoped>
.toolbar {
  position: absolute;
  top: 14px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 30;
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 5px;
  max-width: calc(100% - 160px);
  overflow-x: auto;
}

.tool-btn {
  position: relative;
  width: 38px;
  height: 38px;
  flex-shrink: 0;
}

.lock-btn {
  width: 32px;
  height: 36px;
  flex-shrink: 0;
  color: var(--text-secondary);
}

.shortcut {
  position: absolute;
  right: 4px;
  bottom: 2px;
  font-size: 9px;
  font-weight: 500;
  color: var(--text-muted);
  line-height: 1;
}

.tool-btn.active .shortcut {
  color: var(--color-primary-soft-text);
  opacity: 0.78;
}

@media (max-width: 720px) {
  .toolbar {
    top: auto;
    bottom: 62px;
    max-width: calc(100vw - 24px);
  }
  .shortcut {
    display: none;
  }
}
</style>
