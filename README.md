# vue-xcalidraw

A **Bun workspace monorepo** containing a reusable Excalidraw-style diagram editor library for **Vue 3** and **Nuxt**, plus a live demo app.

## Workspace Structure

```text
vue-xcalidraw/
├── package/   # Reusable library package (`vue-xcalidraw`)
├── app/       # Demo Vue 3 app consuming `vue-xcalidraw` from the workspace
└── package.json
```

## Quick Start

```bash
bun install
bun run build   # Builds `package` (ESM, UMD, CSS, .d.ts) then `app`
bun run dev     # Builds `package` and starts the demo app at http://localhost:5173
```

Other workspace scripts:
- `bun run build:package` — build the `vue-xcalidraw` library into `package/dist/`
- `bun run build:app` — build the demo app into `app/dist/`
- `bun run typecheck` — run `vue-tsc --noEmit` in both workspaces
- `bun run preview` — preview the built demo app

## Using `vue-xcalidraw` in a Vue 3 App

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

You can also register it globally as a plugin:

```ts
import VueXcalidrawPlugin from 'vue-xcalidraw'
import 'vue-xcalidraw/style.css'

app.use(VueXcalidrawPlugin)
```

## Using `vue-xcalidraw` in a Nuxt 3 / 4 App

Wrap the editor in `<ClientOnly>` because rendering uses HTML5 Canvas 2D:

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

## Props, Events & Exposed API

### Props on `<VueXcalidraw />`
| Prop | Type | Default | Description |
|---|---|---|---|
| `initialElements` | `CanvasElement[]` | `undefined` | Seed elements when canvas has no saved state |
| `theme` | `'light' \| 'dark'` | `undefined` | Initial or controlled color theme |
| `showGrid` | `boolean` | `undefined` | Initial dot grid visibility |
| `readOnly` | `boolean` | `false` | Start/switch into read-only presentation mode |
| `storageKey` | `string \| null` | `'vue_xcalidraw_scene_v1'` | `localStorage` key, or `null` to disable auto-save |
| `width` / `height` | `string` | `'100%'` | Container CSS dimensions |

### Events
- `@change(elements)` — emitted when the element array updates
- `@theme-change(theme)` — emitted when toggling light/dark mode
- `@presentation-change(active)` — emitted when entering/exiting presentation mode
- `@ready(store)` — emitted on mount with the underlying store API

### Exposed Methods (template ref)
`getElements()`, `loadScene(elements, state?)`, `clearCanvas()`, `zoomToFit()`, `resetZoom()`, `enterPresentationMode()`, `exitPresentationMode()`, `setTheme(theme)`, `exportPng(options?)`, `exportSvg(options?)`.

## Features
- Hand-drawn rendering via `roughjs` (deterministic per-element seeds + cached drawables) and smooth strokes via `perfect-freehand`
- Tools: Selection (`V`/`1`), Hand/Pan (`H`), Rectangle (`R`/`2`), Diamond (`D`/`3`), Ellipse (`O`/`4`), Arrow (`A`/`5`), Line (`L`/`6`), Freedraw (`P`/`7`), Text (`T`/`8`), Image (`9`), Eraser (`0`/`E`), Tool Lock (`Q`)
- **Excalidraw-style arrow & line binding**: attach endpoints to shapes, text, images, or freedraw strokes; moving, resizing, rotating, or typing inside bound objects updates arrows live
- **Text inside shapes + standalone text**: double-click inside any filled or unfilled shape (or click with `T`, or press `Enter`) to edit built-in wrapped labels that move/rotate/resize with the shape
- **Adaptive `default` stroke color**: renders black in light mode and white in dark mode (and updates exports and inline text editing automatically)
- **Read-only Presentation Mode** (`Alt+P` or **Present** button): pan-only canvas with minimal controls (Exit, Zoom out/reset/in/fit, Export)
- Full Undo/Redo, multi-select, marquee, 8-handle resize, rotation, curved arrows, grouping, z-order layers, clipboard/drag-and-drop, PNG (`1x`/`2x`/`3x`), vector SVG, and JSON import/export (supports legacy `vuecalidraw` and basic `excalidraw` files)
- Styles are scoped under `.vx-root` with absolute positioning inside the container so embedding inside any Vue or Nuxt layout does not affect host page CSS.

See [developer-docs.md](./developer-docs.md) for the full technical architecture report.
