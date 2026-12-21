# vue-xcalidraw — Developer Technical Documentation

This document explains the monorepo layout, file responsibilities, public library API, and internal mechanics of **vue-xcalidraw**, a Bun workspace monorepo containing a reusable Excalidraw-style diagram editor library for **Vue 3 / Nuxt** (`package/`) and its demo application (`app/`).

---

## 1. Tech Stack & Workspace Overview

| Workspace | Package Name | Role |
|---|---|---|
| `/` (root) | `vue-xcalidraw-workspace` | Bun workspace root orchestrating builds, dev server, and typechecks |
| `package/` | `vue-xcalidraw` | Publishable Vue 3 / Nuxt library (ESM + UMD + extracted `style.css` + `.d.ts` declarations) |
| `app/` | `vue-xcalidraw-app` | Minimal demo Vue 3 app importing `vue-xcalidraw` via `"workspace:*"` |

### Core Library Dependencies (`package/package.json`)
| Package | Role |
|---|---|
| `vue` (peerDependency `^3.3 \|\| ^3.4 \|\| ^3.5`) | Host framework (externalized in Vite lib build) |
| `roughjs` (`^4.6.6`) | Hand-drawn sketchy shapes/lines/fills for Canvas 2D and SVG export |
| `perfect-freehand` (`^1.2.2`) | Smooth variable-width freehand drawing strokes |
| `lucide-vue-next` (`^0.468.0`) | Icons for toolbars, inspector, menus, and modals |
| `vite` / `typescript` / `vue-tsc` | Library bundling (`es`, `umd`) and declaration emission (`tsconfig.build.json`) |

---

## 2. High-Level Architecture

`vue-xcalidraw` uses a **singleton composable store** (`useCanvasStore`) paired with an **imperative Canvas 2D render loop** scheduled via `requestAnimationFrame`. The root `<VueXcalidraw />` component wraps everything inside a scoped `.vx-root` container using `position: absolute` for all floating UI chrome so the editor embeds cleanly inside any container size (fullscreen or dashboard panel) without leaking global CSS into a host Vue or Nuxt application.

```mermaid
flowchart TD
    Host["app/src/App.vue (or any Vue/Nuxt host app)"]
    Entry["package/src/index.ts (Plugin, Components, Composables, Utils, Types)"]
    Root["VueXcalidraw.vue (Props, Emits, Exposed API, Shortcuts, Paste, Modals)"]
    Store["useCanvasStore.ts (Singleton State, History, Mutations, Viewport)"]
    Interaction["useCanvasInteraction.ts (Pointer State Machine)"]
    Stage["CanvasStage.vue (Canvas Host, rAF Loop, Inline Text Overlay, Dropzone)"]
    Renderer["utils/renderer.ts (Canvas 2D, RoughJS Cache, Selection Overlay, PNG/SVG Export)"]
    Geometry["utils/geometry.ts (Transforms, Hit-Testing, Handles, Text Wrap/Metrics)"]
    Binding["utils/binding.ts (Arrow Snap Targets, Ray-Boundary Anchors, Live Updates)"]
    Storage["utils/storage.ts (SSR-Safe localStorage, JSON Import/Export, Image I/O)"]
    UI["Floating UI (Toolbar, StylePanel, MainMenu, BottomBar, PresentationBar, Modals, Toast)"]

    Host --> Entry --> Root
    Root --> Stage
    Root --> UI
    Root --> Store
    Stage --> Interaction
    Stage --> Renderer
    Interaction --> Store
    Interaction --> Geometry
    Interaction --> Binding
    Store --> Geometry
    Store --> Binding
    Store --> Storage
    Store --> Renderer
    Renderer --> Geometry
    UI --> Store
    UI --> Renderer
    UI --> Storage
```

---

## 3. File Map

### Root
| File | Responsibility |
|---|---|
| `package.json` | Bun workspace definition (`workspaces: ["package", "app"]`) and root scripts (`dev`, `build`, `build:package`, `build:app`, `typecheck`, `preview`) |
| `bun.lock` | Bun lockfile |
| `README.md` | Quick start, Vue 3 & Nuxt usage examples, API overview |
| `developer-docs.md` | This technical report |

### Library Workspace (`package/`)
| File | Responsibility |
|---|---|
| `package/package.json` | Exports `.` (`dist/vue-xcalidraw.js`, `dist/vue-xcalidraw.umd.cjs`, `dist/index.d.ts`) and `./style.css` (`dist/style.css`); externalizes `vue` as peerDependency |
| `package/vite.config.ts` | Vite library build (`es` + `umd`), single extracted `dist/style.css`, `vue` externalized |
| `package/tsconfig.json` | Strict TypeScript config for editor/typecheck |
| `package/tsconfig.build.json` | Emits `.d.ts` declarations into `package/dist/` (`emitDeclarationOnly: true`, `allowImportingTsExtensions: false`) |
| `package/src/index.ts` | Public entry point: named exports for all components, composables, utilities, types, constants, plus default `VueXcalidrawPlugin` |
| `package/src/style.css` | Library design tokens and utility classes **scoped under `.vx-root`** and `.vx-root[data-theme='dark']` (no global `html`/`body` side effects) |
| `package/src/types/canvas.ts` | All element/state types (`ShapeElement`, `LinearElement`, `ArrowBinding`, `FreedrawElement`, `TextElement`, `ImageElement`, `AppState`, etc.), color palettes, `DEFAULT_STROKE_COLOR = 'default'`, and `resolveStrokeColor(color, theme)` |
| `package/src/utils/id.ts` | `createId()` (`crypto.randomUUID()` with fallback) and deterministic RoughJS `createSeed()` |
| `package/src/utils/geometry.ts` | Rotation, bounds/AABBs, linear normalization, distances, `isPointInsideShape`, `isPointInElement`, handles, coordinate conversions, grid snapping, text metrics, `getShapeLabelInnerRect`, `wrapTextLines` |
| `package/src/utils/binding.ts` | Arrow/line binding engine: `isBindableElement`, `findBindTarget`, `getElementAnchorPoint`, `createBinding`, `recomputeBoundLinearElement`, `updateBoundArrows`, `cleanDanglingBindings` |
| `package/src/utils/renderer.ts` | Canvas 2D renderer (`renderScene`), RoughJS `drawableCache` keyed by `(id, version, theme)`, `imageCache` with `setOnImageLoad`, `perfect-freehand` strokes, arrowheads, shape labels, dot grid, binding highlight halo, selection overlay, `renderExportCanvas`, `exportToSvgString` |
| `package/src/utils/storage.ts` | SSR-safe `localStorage` persistence with configurable `storageKey`, `downloadBlob`, `downloadSceneJson` (`type: 'vue-xcalidraw'`), `parseSceneJson` (supports `vue-xcalidraw`, legacy `vuecalidraw`, and basic `excalidraw` JSON), image data URL & dimension loaders |
| `package/src/composables/useCanvasStore.ts` | Singleton store with SSR-safe initialization, `configureStorage(key)`, container-aware `setViewportSize(w, h)`, history stack (`MAX_HISTORY = 100`), tool/presentation/theme state, element CRUD, grouping, z-order, binding remapping on duplicate/paste, inline text commit, zoom/pan/fit, image insertion, toast queue |
| `package/src/composables/useCanvasInteraction.ts` | Pointer state machine (`idle`, `panning`, `drawing`, `dragging`, `resizing`, `rotating`, `endpoint`, `marquee`, `erasing`), `hitTestTopElement`, `hitTestTopShapeInterior`, spacebar pan override, wheel zoom/pan, live arrow binding previews, single-snapshot undo commits |
| `package/src/components/VueXcalidraw.vue` | Self-contained root editor component with props (`initialElements`, `theme`, `showGrid`, `readOnly`, `storageKey`, `width`, `height`), emits (`change`, `themeChange`, `presentationChange`, `ready`), `defineExpose` API, keyboard/paste routing, and `.vx-root` host |
| `package/src/components/CanvasStage.vue` | Canvas container, `ResizeObserver`, coalesced `requestAnimationFrame` loop, unified inline `<textarea>` overlay for standalone text & shape labels (focus guard + auto-grow), drag-and-drop loader |
| `package/src/components/Toolbar.vue` | Top-center tool dock (`position: absolute`) with tool lock toggle and shortcuts |
| `package/src/components/StylePanel.vue` | Contextual left inspector (`position: absolute`) for stroke (including adaptive `default` swatch), background, fill style, width, dash, sloppiness, roundness, arrowheads, text/label typography, opacity, layers, and actions |
| `package/src/components/MainMenu.vue` | Top-left menu (`position: absolute`): Open, Save JSON, Export, Presentation mode, Grid/Snap toggles, Theme toggle, Shortcuts, Reset canvas, Background swatches |
| `package/src/components/BottomBar.vue` | Top-right flex container holding **Present** and **Export** side-by-side (fixes earlier overlap!), bottom-left zoom & undo/redo controls, bottom-right help button |
| `package/src/components/PresentationBar.vue` | Minimal bottom-center bar shown only in read-only Presentation Mode (Exit, Zoom out/reset/in/fit, Export) |
| `package/src/components/ExportModal.vue` | Export preview & download modal (PNG `1x`/`2x`/`3x`, copy PNG, vector SVG, background toggle); scoped inside `.vx-root` |
| `package/src/components/ShortcutsModal.vue` | Keyboard shortcuts reference dialog |
| `package/src/components/Toast.vue` | Notification toast stack |

### Demo Workspace (`app/`)
| File | Responsibility |
|---|---|
| `app/package.json` | Depends on `vue` and `"vue-xcalidraw": "workspace:*"` |
| `app/vite.config.ts` | Standard Vite Vue app config (port `5173`, `host: true`) |
| `app/tsconfig.json` | Strict TypeScript config for demo app |
| `app/index.html` | HTML shell loading Google Fonts and mounting `src/main.ts` |
| `app/src/style.css` | Full-viewport host page reset (`html, body, #app`) |
| `app/src/main.ts` | Imports `'vue-xcalidraw/style.css'` and mounts `App.vue` |
| `app/src/App.vue` | Thin demo wrapper rendering `<VueXcalidraw storage-key="vue_xcalidraw_demo_v1" />` |

---

## 4. Deep Dive: Key Subsystems

### 4.1 Library Packaging, Relative Imports & SSR Safety
- All internal imports inside `package/src/` use **relative paths** (not `@/` aliases) so emitted `.d.ts` files resolve cleanly in any consuming TypeScript project.
- All floating UI components use `position: absolute` inside `.vx-root` (`position: relative; overflow: hidden`), and CSS variables/resets are scoped to `.vx-root` and `.vx-root[data-theme='dark']` so host Vue/Nuxt apps remain unaffected.
- `storage.ts`, `CanvasStage.vue`, and `useCanvasStore.ts` guard `window` and `localStorage` access for safe SSR evaluation in Nuxt (wrap `<VueXcalidraw />` in `<ClientOnly>` when rendering).
- `CanvasStage.vue` reports container dimensions via `store.setViewportSize(w, h)` so `zoomToFit()` and `zoomBy()` center on the component's actual box rather than assuming `window.innerWidth`/`innerHeight`.

### 4.2 Rendering Pipeline & RoughJS Caching
- State changes call `store.bumpRender()` → increments `renderVersion` → `CanvasStage.vue` coalesces renders in `requestAnimationFrame`.
- `renderScene()` scales the backing buffer by `devicePixelRatio`, paints background + optional dot grid, applies `translate(scrollX, scrollY) → scale(zoom, zoom)`, draws elements, binding halo, selection overlay, and marquee box.
- `drawableCache` stores generated RoughJS `Drawable[]` keyed by `el.id` and validates `(version, theme)` so shapes never jitter during pan/zoom/drag and flip immediately when switching themes.

### 4.3 Adaptive `'default'` Stroke Color & Dark Mode
- `resolveStrokeColor(color, theme)` maps `'default'` to `#1e1e1e` (light) or `#f1f3f5` (dark), leaving explicit hex colors intact.
- Used across RoughJS strokes, arrowheads, freedraw fills, standalone text, shape labels, inline `<textarea>`, PNG export, and SVG export.
- `setTheme()` updates `appState.theme` (reflected on `.vx-root[data-theme]`), swaps default canvas backgrounds, and clears `drawableCache`.

### 4.4 Arrow & Line Binding
- `findBindTarget()` finds the closest bindable element (`rectangle`, `diamond`, `ellipse`, `text`, `image`, `freedraw`) within `max(18 / zoom, 10)` world px, preferring smaller nested elements when inside overlapping shapes.
- `getElementAnchorPoint()` intersects the ray from the opposite endpoint (or curve midpoint) to target center against the element's rotated boundary and backs off by `gap` (`6px` arrow, `2px` line).
- `updateBoundArrows()` runs live on drag, resize, rotate, flip, nudge, style change, and text typing.
- Moving an arrow without its bound target detaches that endpoint; moving both preserves the binding. Duplicate/paste remaps binding IDs; delete/erase strips dangling references.

### 4.5 Hit-Testing & Text Inside Shapes
- `isPointInElement()` keeps unfilled unlabeled shapes border-hittable (click through hollow frames), while filled or labeled shapes are hittable across their full interior.
- `isPointInsideShape()` + `hitTestTopShapeInterior()` allow double-clicking (or clicking with `T`) **anywhere inside** a filled or unfilled rectangle/diamond/ellipse to edit its built-in `label`, which moves/rotates/resizes with the shape and auto-grows height when wrapped lines overflow.
- Inline `<textarea>` uses `e.preventDefault()` on `pointerdown`, a `180ms` blur guard, next-frame re-focus, `user-select: text`, and stopped key/pointer propagation to prevent premature blur or accidental shape shortcuts.

### 4.6 Presentation Mode
- `enterPresentationMode()` commits active text edits, saves `toolBeforePresentation`, sets `tool = 'hand'`, clears selection/overlays, and calls `zoomToFit()`.
- Strictly read-only: only panning, zooming, zoom-to-fit, export, and exit (`Esc` / button / `Alt+P`) remain active via `PresentationBar.vue`.

### 4.7 Persistence & Export
- Debounced `localStorage` auto-save (300 ms) using the configurable `storageKey` prop (pass `:storage-key="null"` to disable).
- `parseSceneJson()` accepts native `'vue-xcalidraw'` files, legacy `'vuecalidraw'` files, and best-effort imports of standard Excalidraw JSON.
- `renderExportCanvas()` renders `1x`/`2x`/`3x` PNGs with optional background; `exportToSvgString()` emits true vector SVG via `rough.svg(...)`.

---

## 5. Known Notes

- **Fixed in this refactor**: The earlier top-right overlap between **Present** and **Export** has been resolved by grouping both buttons inside `.top-right` in `package/src/components/BottomBar.vue`.
- **Single store instance**: `useCanvasStore` currently holds module-level singleton state (fine for one editor per page; if mounting multiple independent `<VueXcalidraw />` editors simultaneously on the same page is needed later, refactor the store to `provide`/`inject` per instance).
- **Automated tests**: Verification currently relies on `bun run build` and `bun run typecheck` (`vue-tsc`).
