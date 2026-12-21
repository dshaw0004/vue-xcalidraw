# vue-xcalidraw

> A hand-drawn, Excalidraw-style whiteboard & diagram editor for **Vue 3** and **Nuxt** — powered by HTML5 Canvas 2D, `roughjs`, and `perfect-freehand`.

[![npm version](https://img.shields.io/npm/v/vue-xcalidraw?color=6965db)](https://www.npmjs.com/package/vue-xcalidraw)
[![license](https://img.shields.io/npm/l/vue-xcalidraw?color=2f9e44)](https://www.npmjs.com/package/vue-xcalidraw)
[![Vue 3](https://img.shields.io/badge/Vue-3.3%2B-42b883?logo=vuedotjs&logoColor=white)](https://vuejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-ready-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

Drop a complete, sketchy diagramming studio into any Vue or Nuxt application — with smart arrow binding, text directly inside shapes, adaptive light/dark themes, read-only presentation mode, and PNG/SVG/JSON export. All styles are scoped under `.vx-root` so your host app's CSS is never polluted.

---

## Highlights

- **Hand-drawn Aesthetic** — Powered by `roughjs` with deterministic per-element seeds and cached drawables (zero jitter while panning/zooming/dragging) plus smooth variable-width freehand strokes via `perfect-freehand`.
- **Smart Arrow & Line Binding** — Attach arrows/lines to rectangles, diamonds, ellipses, text, images, or freedraw strokes. Moving, resizing, rotating, or typing inside bound objects dynamically updates attached arrows. Supports curved (quadratic) arrows with midpoint drag handles.
- **Text Inside Shapes + Standalone Text** — Double-click inside any filled or unfilled shape (or click with `T`, or press `Enter` on a selected shape) to type wrapped labels that move, rotate, resize, and auto-grow with the shape.
- **Adaptive `default` Stroke Color** — Automatically renders crisp black (`#1e1e1e`) in light mode and white (`#f1f3f5`) in dark mode across canvas rendering, inline editing, and PNG/SVG exports.
- **Read-Only Presentation Mode** — Switch to a clean pan-and-zoom-only viewer (`Alt+P` or **Present** button) with minimal controls: Exit, Zoom out/reset/in/fit, and Export.
- **Container-Friendly & Scoped CSS** — Uses `position: absolute` inside `.vx-root` so it fits fullscreen layouts, split panes, dashboards, or modals cleanly.
- **Persistence & Export** — Optional `localStorage` auto-save, JSON save/load (supports legacy `vuecalidraw` and basic `.excalidraw` imports), high-DPI PNG export (`1x`/`2x`/`3x` + copy to clipboard), and true vector SVG export.
- **Full TypeScript Support** — Ships with full `.d.ts` declarations for components, props, composables, utilities, and element types.

---

## Installation

```bash
# npm
npm install vue-xcalidraw

# bun
bun add vue-xcalidraw

# pnpm
pnpm add vue-xcalidraw

# yarn
yarn add vue-xcalidraw
```

> **Peer dependency:** `vue` (`^3.3.0 || ^3.4.0 || ^3.5.0`)

---

## Quick Start

### Vue 3

```ts
// main.ts
import { createApp } from 'vue'
import 'vue-xcalidraw/style.css'
import App from './App.vue'

createApp(App).mount('#app')
```

```vue
<!-- App.vue -->
<script setup lang="ts">
import { VueXcalidraw } from 'vue-xcalidraw'
</script>

<template>
  <div style="width: 100vw; height: 100vh">
    <VueXcalidraw storage-key="my_diagram_v1" />
  </div>
</template>
```

### Global Plugin Registration

```ts
// main.ts
import { createApp } from 'vue'
import VueXcalidrawPlugin from 'vue-xcalidraw'
import 'vue-xcalidraw/style.css'
import App from './App.vue'

createApp(App).use(VueXcalidrawPlugin).mount('#app')
```

### Nuxt 3 / 4

Because rendering uses HTML5 Canvas 2D, wrap `<VueXcalidraw />` in `<ClientOnly>`:

```vue
<script setup lang="ts">
import { VueXcalidraw } from 'vue-xcalidraw'
import 'vue-xcalidraw/style.css'
</script>

<template>
  <ClientOnly>
    <div style="width: 100%; height: 80vh">
      <VueXcalidraw storage-key="nuxt_diagram_v1" />
    </div>
  </ClientOnly>
</template>
```

### Optional: Handwritten Fonts

For the authentic Excalidraw look, include Google Fonts in your app's `index.html` (or Nuxt `app.head.link`):

```html
<link
  href="https://fonts.googleapis.com/css2?family=Architects+Daughter&family=Caveat:wght@400..700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Patrick+Hand&display=swap"
  rel="stylesheet"
/>
```

---

## Read-Only Presentation Mode & Embedded Example

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { VueXcalidraw, type CanvasElement } from 'vue-xcalidraw'
import 'vue-xcalidraw/style.css'

const editorRef = ref<InstanceType<typeof VueXcalidraw> | null>(null)
const elements = ref<CanvasElement[]>([])
const readOnly = ref(false)

function handleExportSvg() {
  const svg = editorRef.value?.exportSvg({ background: true, padding: 24 })
  console.log(svg)
}
</script>

<template>
  <div style="width: 100%; height: 600px; border: 1px solid #e5e7eb; border-radius: 12px">
    <VueXcalidraw
      ref="editorRef"
      :initial-elements="elements"
      :read-only="readOnly"
      :storage-key="null"
      theme="light"
      @change="(els) => (elements = els)"
      @presentation-change="(active) => (readOnly = active)"
    />
  </div>
</template>
```

---

## Component API (`<VueXcalidraw />`)

### Props

| Prop | Type | Default | Description |
|---|---|---|---|
| `initialElements` | `CanvasElement[]` | `undefined` | Seed elements on mount when no saved state exists |
| `theme` | `'light' \| 'dark'` | `undefined` | Initial or controlled color theme |
| `showGrid` | `boolean` | `undefined` | Initial dot grid visibility |
| `readOnly` | `boolean` | `false` | Start or switch into read-only presentation mode (pan & zoom only) |
| `storageKey` | `string \| null` | `'vue_xcalidraw_scene_v1'` | `localStorage` key for auto-save. Pass `null` to disable persistence |
| `width` | `string` | `'100%'` | CSS width of the editor root container |
| `height` | `string` | `'100%'` | CSS height of the editor root container |

### Events

| Event | Payload | Description |
|---|---|---|
| `@change` | `elements: CanvasElement[]` | Emitted whenever the canvas element list updates |
| `@theme-change` | `theme: 'light' \| 'dark'` | Emitted when switching between light and dark mode |
| `@presentation-change` | `active: boolean` | Emitted when entering or exiting presentation mode |
| `@ready` | `store: ReturnType<typeof useCanvasStore>` | Emitted on mount with the underlying store API |

### Exposed Methods (via template `ref`)

| Method | Signature | Description |
|---|---|---|
| `getElements` | `() => CanvasElement[]` | Returns all active (non-deleted) elements |
| `loadScene` | `(elements: CanvasElement[], state?: Partial<AppState>) => void` | Replaces the canvas scene and zooms to fit |
| `clearCanvas` | `() => void` | Clears all elements (undoable) |
| `zoomToFit` | `() => void` | Fits all elements within the editor container |
| `resetZoom` | `() => void` | Resets zoom to `100%` |
| `enterPresentationMode` | `() => void` | Enters read-only pan/zoom viewer |
| `exitPresentationMode` | `() => void` | Returns to edit mode and restores previous tool |
| `setTheme` | `(theme: 'light' \| 'dark') => void` | Switches theme and refreshes adaptive strokes |
| `exportPng` | `(options?: { background?: boolean; padding?: number; scale?: number }) => HTMLCanvasElement` | Renders diagram to an offscreen `<canvas>` |
| `exportSvg` | `(options?: { background?: boolean; padding?: number }) => string` | Serializes diagram as a standalone vector SVG string |

---

## Named Exports

If you want to build a custom UI or work with scene data directly:

- **Components:** `VueXcalidraw`, `CanvasStage`, `Toolbar`, `StylePanel`, `MainMenu`, `BottomBar`, `PresentationBar`, `ExportModal`, `ShortcutsModal`, `Toast`
- **Plugin:** `VueXcalidrawPlugin` (also default export)
- **Composables:** `useCanvasStore`, `useCanvasInteraction`
- **Utilities:** `renderScene`, `renderExportCanvas`, `exportToSvgString`, `parseSceneJson`, `downloadSceneJson`, `resolveStrokeColor`, `updateBoundArrows`, `findBindTarget`, `isPointInElement`, `isPointInsideShape`, `createId`, `createSeed`, and geometry helpers
- **Types & Constants:** `CanvasElement`, `ShapeElement`, `LinearElement`, `FreedrawElement`, `TextElement`, `ImageElement`, `ArrowBinding`, `AppState`, `DEFAULT_STROKE_COLOR`, `DEFAULT_APP_STATE`, color palettes, and more

---

## Keyboard Shortcuts

### Tools
| Shortcut | Action |
|---|---|
| `V` / `1` | Selection tool |
| `H` | Hand (pan) tool |
| `R` / `2` | Rectangle |
| `D` / `3` | Diamond |
| `O` / `4` | Ellipse |
| `A` / `5` | Arrow |
| `L` / `6` | Line |
| `P` / `7` | Freedraw |
| `T` / `8` | Text |
| `9` | Insert image |
| `E` / `0` | Eraser |
| `Q` | Lock/unlock active tool |

### Editing & View
| Shortcut | Action |
|---|---|
| `Enter` / Double-click | Edit text inside shape or standalone text |
| `Ctrl/Cmd + Z` / `Shift + Z` | Undo / Redo |
| `Ctrl/Cmd + C` / `X` / `V` | Copy / Cut / Paste (supports images too) |
| `Ctrl/Cmd + D` | Duplicate selection (preserves arrow bindings) |
| `Ctrl/Cmd + G` / `Shift + G` | Group / Ungroup |
| `Ctrl/Cmd + ]` / `[` | Bring forward / Send backward (`Shift` for front/back) |
| `Arrow keys` (`+ Shift`) | Nudge selection by `1px` (`10px`) |
| `Space + Drag` | Pan canvas temporarily |
| `Ctrl/Cmd + Scroll` or `±` / `0` | Zoom in / out / reset `100%` |
| `Shift + 1` | Zoom to fit |
| `Alt + P` | Toggle read-only Presentation Mode |
| `Ctrl/Cmd + O` / `S` / `E` | Open JSON / Save JSON / Export modal |
| `?` | Open keyboard shortcuts modal |

---

## Notes

- **Important:** Always import `vue-xcalidraw/style.css` once in your app entry point.
- **Multiple instances:** Currently the internal `useCanvasStore` uses a module-level singleton, best suited for one editor instance per page.
- **License:** MIT
