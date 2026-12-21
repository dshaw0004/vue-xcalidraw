import type { App, Plugin } from 'vue'
import './style.css'
import VueXcalidraw from './components/VueXcalidraw.vue'

// Components
export { default as VueXcalidraw } from './components/VueXcalidraw.vue'
export { default as CanvasStage } from './components/CanvasStage.vue'
export { default as Toolbar } from './components/Toolbar.vue'
export { default as StylePanel } from './components/StylePanel.vue'
export { default as MainMenu } from './components/MainMenu.vue'
export { default as BottomBar } from './components/BottomBar.vue'
export { default as PresentationBar } from './components/PresentationBar.vue'
export { default as ExportModal } from './components/ExportModal.vue'
export { default as ShortcutsModal } from './components/ShortcutsModal.vue'
export { default as Toast } from './components/Toast.vue'

// Composables
export { useCanvasStore } from './composables/useCanvasStore'
export { useCanvasInteraction } from './composables/useCanvasInteraction'

// Utilities
export {
  renderScene,
  renderExportCanvas,
  exportToSvgString,
  clearRendererCache,
  setOnImageLoad,
} from './utils/renderer'
export {
  saveSceneToStorage,
  loadSceneFromStorage,
  downloadBlob,
  downloadSceneJson,
  parseSceneJson,
  readFileAsDataUrl,
  loadImageDimensions,
} from './utils/storage'
export {
  isBindableElement,
  findBindTarget,
  getElementAnchorPoint,
  createBinding,
  recomputeBoundLinearElement,
  updateBoundArrows,
  cleanDanglingBindings,
} from './utils/binding'
export {
  rotatePoint,
  getElementCenter,
  getElementBounds,
  getElementAABB,
  getCommonBounds,
  isPointInsideShape,
  isPointInElement,
  screenToWorld,
  worldToScreen,
  measureTextDimensions,
  wrapTextLines,
  getShapeLabelInnerRect,
} from './utils/geometry'
export { createId, createSeed } from './utils/id'

// Types & constants
export * from './types/canvas'
export type { VueXcalidrawProps } from './components/VueXcalidraw.vue'

// Vue plugin for `app.use(VueXcalidrawPlugin)`
export const VueXcalidrawPlugin: Plugin = {
  install(app: App) {
    app.component('VueXcalidraw', VueXcalidraw)
  },
}

export default VueXcalidrawPlugin
