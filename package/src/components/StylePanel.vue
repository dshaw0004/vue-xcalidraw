<script setup lang="ts">
import { computed } from 'vue'
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Copy,
  FlipHorizontal2,
  FlipVertical2,
  Group,
  Trash2,
  Ungroup,
} from 'lucide-vue-next'
import {
  BG_COLORS_DARK,
  BG_COLORS_LIGHT,
  DEFAULT_STROKE_COLOR,
  STROKE_COLORS_DARK,
  STROKE_COLORS_LIGHT,
  resolveStrokeColor,
  type Arrowhead,
  type CanvasElement,
  type FillStyle,
  type FontFamily,
  type LinearElement,
  type Roundness,
  type StrokeStyle,
  type TextAlign,
  type TextElement,
} from '../types/canvas'
import { useCanvasStore } from '../composables/useCanvasStore'

const store = useCanvasStore()
const { appState } = store

const selected = computed(() => store.selectedElements.value)
const hasSelection = computed(() => selected.value.length > 0)
const primaryEl = computed<CanvasElement | null>(() => selected.value[0] ?? null)

const isVisible = computed(() => {
  if (hasSelection.value) return true
  return (
    appState.tool === 'rectangle' ||
    appState.tool === 'diamond' ||
    appState.tool === 'ellipse' ||
    appState.tool === 'arrow' ||
    appState.tool === 'line' ||
    appState.tool === 'freedraw' ||
    appState.tool === 'text'
  )
})

const strokePalette = computed(() =>
  appState.theme === 'dark' ? STROKE_COLORS_DARK : STROKE_COLORS_LIGHT
)
const bgPalette = computed(() =>
  appState.theme === 'dark' ? BG_COLORS_DARK : BG_COLORS_LIGHT
)

const showBackground = computed(() => {
  if (hasSelection.value) {
    return selected.value.some(
      (e) => e.type === 'rectangle' || e.type === 'diamond' || e.type === 'ellipse'
    )
  }
  return (
    appState.tool === 'rectangle' ||
    appState.tool === 'diamond' ||
    appState.tool === 'ellipse'
  )
})

const showStrokeOptions = computed(() => {
  if (hasSelection.value) {
    return selected.value.some((e) => e.type !== 'text' && e.type !== 'image')
  }
  return appState.tool !== 'text'
})

const showRoughness = computed(() => {
  if (hasSelection.value) {
    return selected.value.some(
      (e) => e.type !== 'text' && e.type !== 'image' && e.type !== 'freedraw'
    )
  }
  return appState.tool !== 'text' && appState.tool !== 'freedraw'
})

const showRoundness = computed(() => {
  if (hasSelection.value) {
    return selected.value.some(
      (e) =>
        e.type === 'rectangle' ||
        e.type === 'diamond' ||
        e.type === 'line' ||
        e.type === 'arrow'
    )
  }
  return (
    appState.tool === 'rectangle' ||
    appState.tool === 'diamond' ||
    appState.tool === 'line' ||
    appState.tool === 'arrow'
  )
})

const showTextOptions = computed(() => {
  if (hasSelection.value) {
    return selected.value.some(
      (e) =>
        e.type === 'text' ||
        ((e.type === 'rectangle' || e.type === 'diamond' || e.type === 'ellipse') &&
          Boolean(e.label))
    )
  }
  return appState.tool === 'text'
})

const showArrowOptions = computed(() => {
  if (hasSelection.value) return selected.value.some((e) => e.type === 'arrow')
  return appState.tool === 'arrow'
})

const showColorStroke = computed(() => {
  if (hasSelection.value) return selected.value.some((e) => e.type !== 'image')
  return true
})

// Active values reflect primary selected element or current defaults
const activeStroke = computed(() => primaryEl.value?.strokeColor ?? appState.currentStrokeColor)
const activeBg = computed(() => primaryEl.value?.backgroundColor ?? appState.currentBackgroundColor)
const activeFillStyle = computed(() => primaryEl.value?.fillStyle ?? appState.currentFillStyle)
const activeStrokeWidth = computed(() => primaryEl.value?.strokeWidth ?? appState.currentStrokeWidth)
const activeStrokeStyle = computed(() => primaryEl.value?.strokeStyle ?? appState.currentStrokeStyle)
const activeRoughness = computed(() => primaryEl.value?.roughness ?? appState.currentRoughness)
const activeRoundness = computed(() => primaryEl.value?.roundness ?? appState.currentRoundness)
const activeOpacity = computed(() => primaryEl.value?.opacity ?? appState.currentOpacity)

const textEl = computed(() =>
  selected.value.find((e) => e.type === 'text') as TextElement | undefined
)
const labeledShapeEl = computed(() =>
  selected.value.find(
    (e) =>
      (e.type === 'rectangle' || e.type === 'diamond' || e.type === 'ellipse') &&
      Boolean(e.label)
  ) as (CanvasElement & { label?: string; labelFontFamily?: FontFamily; labelFontSize?: number; labelAlign?: TextAlign }) | undefined
)
const activeFontFamily = computed(
  () => textEl.value?.fontFamily ?? labeledShapeEl.value?.labelFontFamily ?? appState.currentFontFamily
)
const activeFontSize = computed(
  () => textEl.value?.fontSize ?? labeledShapeEl.value?.labelFontSize ?? appState.currentFontSize
)
const activeTextAlign = computed(
  () => textEl.value?.textAlign ?? labeledShapeEl.value?.labelAlign ?? appState.currentTextAlign
)

const arrowEl = computed(() =>
  selected.value.find((e) => e.type === 'arrow') as LinearElement | undefined
)
const activeStartArrow = computed(() => arrowEl.value?.startArrowhead ?? appState.currentStartArrowhead)
const activeEndArrow = computed(() => arrowEl.value?.endArrowhead ?? appState.currentEndArrowhead)

const canGroup = computed(() => selected.value.length >= 2)
const canUngroup = computed(() => selected.value.some((e) => e.groupIds.length > 0))

function setStrokeColor(color: string) {
  appState.currentStrokeColor = color
  store.applyStyleToSelected({ strokeColor: color })
}

function setBgColor(color: string) {
  appState.currentBackgroundColor = color
  store.applyStyleToSelected({ backgroundColor: color })
}

function setFillStyle(style: FillStyle) {
  appState.currentFillStyle = style
  store.applyStyleToSelected({ fillStyle: style })
}

function setStrokeWidth(w: number) {
  appState.currentStrokeWidth = w
  store.applyStyleToSelected({ strokeWidth: w })
}

function setStrokeStyle(s: StrokeStyle) {
  appState.currentStrokeStyle = s
  store.applyStyleToSelected({ strokeStyle: s })
}

function setRoughness(r: number) {
  appState.currentRoughness = r
  store.applyStyleToSelected({ roughness: r })
}

function setRoundness(r: Roundness) {
  appState.currentRoundness = r
  store.applyStyleToSelected({ roundness: r })
}

function setOpacity(e: Event) {
  const val = Number((e.target as HTMLInputElement).value)
  appState.currentOpacity = val
  store.applyStyleToSelected({ opacity: val }, false)
}

function commitOpacity() {
  if (hasSelection.value) store.pushHistory()
}

function setFontFamily(f: FontFamily) {
  appState.currentFontFamily = f
  if (selected.value.some((e) => e.type === 'text')) {
    store.applyStyleToSelected({ fontFamily: f } as Partial<CanvasElement>)
  }
  if (selected.value.some((e) => e.type === 'rectangle' || e.type === 'diamond' || e.type === 'ellipse')) {
    store.applyStyleToSelected({ labelFontFamily: f } as Partial<CanvasElement>)
  }
}

function setFontSize(s: number) {
  appState.currentFontSize = s
  if (selected.value.some((e) => e.type === 'text')) {
    store.applyStyleToSelected({ fontSize: s } as Partial<CanvasElement>)
  }
  if (selected.value.some((e) => e.type === 'rectangle' || e.type === 'diamond' || e.type === 'ellipse')) {
    store.applyStyleToSelected({ labelFontSize: s } as Partial<CanvasElement>)
  }
}

function setTextAlign(a: TextAlign) {
  appState.currentTextAlign = a
  if (selected.value.some((e) => e.type === 'text')) {
    store.applyStyleToSelected({ textAlign: a } as Partial<CanvasElement>)
  }
  if (selected.value.some((e) => e.type === 'rectangle' || e.type === 'diamond' || e.type === 'ellipse')) {
    store.applyStyleToSelected({ labelAlign: a } as Partial<CanvasElement>)
  }
}

function setStartArrow(a: Arrowhead) {
  appState.currentStartArrowhead = a
  store.applyStyleToSelected({ startArrowhead: a } as Partial<CanvasElement>)
}

function setEndArrow(a: Arrowhead) {
  appState.currentEndArrowhead = a
  store.applyStyleToSelected({ endArrowhead: a } as Partial<CanvasElement>)
}

const arrowheadOptions: { value: Arrowhead; label: string }[] = [
  { value: 'none', label: '—' },
  { value: 'arrow', label: '→' },
  { value: 'triangle', label: '▸' },
  { value: 'dot', label: '•' },
  { value: 'bar', label: '|' },
]
</script>

<template>
  <Transition name="panel">
    <aside v-if="isVisible" class="style-panel island" aria-label="Element properties">
      <!-- Stroke Color -->
      <section v-if="showColorStroke" class="prop-group">
        <div class="prop-label">Stroke</div>
        <div class="swatch-row">
          <button
            v-for="color in strokePalette"
            :key="color"
            class="swatch"
            :class="{ active: activeStroke === color, 'default-stroke': color === DEFAULT_STROKE_COLOR }"
            :style="color !== DEFAULT_STROKE_COLOR ? { backgroundColor: color } : undefined"
            :title="color === DEFAULT_STROKE_COLOR ? 'Default (black in light mode, white in dark mode)' : color"
            :aria-label="color === DEFAULT_STROKE_COLOR ? 'Default stroke color' : color"
            @click="setStrokeColor(color)"
          />
          <label class="swatch color-picker-swatch" title="Custom color">
            <input
              type="color"
              :value="resolveStrokeColor(activeStroke, appState.theme).startsWith('#') ? resolveStrokeColor(activeStroke, appState.theme) : '#1e1e1e'"
              @input="setStrokeColor(($event.target as HTMLInputElement).value)"
            />
          </label>
        </div>
      </section>

      <!-- Background Color -->
      <section v-if="showBackground" class="prop-group">
        <div class="prop-label">Background</div>
        <div class="swatch-row">
          <button
            v-for="color in bgPalette"
            :key="color"
            class="swatch"
            :class="{ active: activeBg === color, transparent: color === 'transparent' }"
            :style="color !== 'transparent' ? { backgroundColor: color } : undefined"
            :title="color === 'transparent' ? 'Transparent' : color"
            @click="setBgColor(color)"
          />
          <label class="swatch color-picker-swatch" title="Custom fill color">
            <input
              type="color"
              :value="activeBg.startsWith('#') ? activeBg : '#a5d8ff'"
              @input="setBgColor(($event.target as HTMLInputElement).value)"
            />
          </label>
        </div>
      </section>

      <!-- Fill Style -->
      <section v-if="showBackground && activeBg !== 'transparent'" class="prop-group">
        <div class="prop-label">Fill</div>
        <div class="seg-row">
          <button
            class="seg-btn"
            :class="{ active: activeFillStyle === 'hachure' }"
            title="Hachure"
            @click="setFillStyle('hachure')"
          >
            <svg viewBox="0 0 20 20" width="16" height="16">
              <path d="M4 10l6-6M4 16L16 4M10 16l6-6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
            </svg>
          </button>
          <button
            class="seg-btn"
            :class="{ active: activeFillStyle === 'cross-hatch' }"
            title="Cross-hatch"
            @click="setFillStyle('cross-hatch')"
          >
            <svg viewBox="0 0 20 20" width="16" height="16">
              <path d="M4 10l6-6M4 16L16 4M10 16l6-6M4 4l12 12M10 4l6 6M4 10l6 6" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" />
            </svg>
          </button>
          <button
            class="seg-btn"
            :class="{ active: activeFillStyle === 'solid' }"
            title="Solid"
            @click="setFillStyle('solid')"
          >
            <svg viewBox="0 0 20 20" width="16" height="16">
              <rect x="4" y="4" width="12" height="12" rx="2" fill="currentColor" />
            </svg>
          </button>
        </div>
      </section>

      <!-- Stroke Width -->
      <section v-if="showStrokeOptions" class="prop-group">
        <div class="prop-label">Stroke width</div>
        <div class="seg-row">
          <button
            class="seg-btn"
            :class="{ active: activeStrokeWidth === 1 }"
            title="Thin"
            @click="setStrokeWidth(1)"
          >
            <span class="line-sample" style="height: 1.5px" />
          </button>
          <button
            class="seg-btn"
            :class="{ active: activeStrokeWidth === 2 }"
            title="Bold"
            @click="setStrokeWidth(2)"
          >
            <span class="line-sample" style="height: 3px" />
          </button>
          <button
            class="seg-btn"
            :class="{ active: activeStrokeWidth === 4 }"
            title="Extra bold"
            @click="setStrokeWidth(4)"
          >
            <span class="line-sample" style="height: 5px" />
          </button>
        </div>
      </section>

      <!-- Stroke Style -->
      <section v-if="showStrokeOptions && appState.tool !== 'freedraw'" class="prop-group">
        <div class="prop-label">Stroke style</div>
        <div class="seg-row">
          <button
            class="seg-btn"
            :class="{ active: activeStrokeStyle === 'solid' }"
            title="Solid"
            @click="setStrokeStyle('solid')"
          >
            <svg viewBox="0 0 24 10" width="20" height="10">
              <line x1="2" y1="5" x2="22" y2="5" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
            </svg>
          </button>
          <button
            class="seg-btn"
            :class="{ active: activeStrokeStyle === 'dashed' }"
            title="Dashed"
            @click="setStrokeStyle('dashed')"
          >
            <svg viewBox="0 0 24 10" width="20" height="10">
              <line x1="2" y1="5" x2="22" y2="5" stroke="currentColor" stroke-width="2" stroke-dasharray="4 3" stroke-linecap="round" />
            </svg>
          </button>
          <button
            class="seg-btn"
            :class="{ active: activeStrokeStyle === 'dotted' }"
            title="Dotted"
            @click="setStrokeStyle('dotted')"
          >
            <svg viewBox="0 0 24 10" width="20" height="10">
              <line x1="2" y1="5" x2="22" y2="5" stroke="currentColor" stroke-width="2.2" stroke-dasharray="1 4" stroke-linecap="round" />
            </svg>
          </button>
        </div>
      </section>

      <!-- Sloppiness / Roughness -->
      <section v-if="showRoughness" class="prop-group">
        <div class="prop-label">Sloppiness</div>
        <div class="seg-row">
          <button
            class="seg-btn"
            :class="{ active: activeRoughness === 0 }"
            title="Architect (clean)"
            @click="setRoughness(0)"
          >
            <svg viewBox="0 0 24 14" width="20" height="12">
              <line x1="2" y1="7" x2="22" y2="7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
            </svg>
          </button>
          <button
            class="seg-btn"
            :class="{ active: activeRoughness === 1 }"
            title="Artist (sketchy)"
            @click="setRoughness(1)"
          >
            <svg viewBox="0 0 24 14" width="20" height="12">
              <path d="M2 8Q7 5 12 7T22 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
            </svg>
          </button>
          <button
            class="seg-btn"
            :class="{ active: activeRoughness === 2 }"
            title="Cartoonist (rough)"
            @click="setRoughness(2)"
          >
            <svg viewBox="0 0 24 14" width="20" height="12">
              <path d="M2 9Q6 2 10 9T18 5T22 8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
            </svg>
          </button>
        </div>
      </section>

      <!-- Edges / Roundness -->
      <section v-if="showRoundness" class="prop-group">
        <div class="prop-label">Edges</div>
        <div class="seg-row">
          <button
            class="seg-btn"
            :class="{ active: activeRoundness === 'sharp' }"
            title="Sharp"
            @click="setRoundness('sharp')"
          >
            <svg viewBox="0 0 20 20" width="16" height="16">
              <rect x="4" y="4" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" />
            </svg>
          </button>
          <button
            class="seg-btn"
            :class="{ active: activeRoundness === 'round' }"
            title="Round"
            @click="setRoundness('round')"
          >
            <svg viewBox="0 0 20 20" width="16" height="16">
              <rect x="4" y="4" width="12" height="12" rx="4" fill="none" stroke="currentColor" stroke-width="1.8" />
            </svg>
          </button>
        </div>
      </section>

      <!-- Arrowheads -->
      <section v-if="showArrowOptions" class="prop-group">
        <div class="prop-label">Arrowheads</div>
        <div class="arrow-row">
          <span class="mini-label">Start</span>
          <div class="seg-row compact">
            <button
              v-for="opt in arrowheadOptions"
              :key="`s-${opt.value}`"
              class="seg-btn sm"
              :class="{ active: activeStartArrow === opt.value }"
              :title="opt.value"
              @click="setStartArrow(opt.value)"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>
        <div class="arrow-row">
          <span class="mini-label">End</span>
          <div class="seg-row compact">
            <button
              v-for="opt in arrowheadOptions"
              :key="`e-${opt.value}`"
              class="seg-btn sm"
              :class="{ active: activeEndArrow === opt.value }"
              :title="opt.value"
              @click="setEndArrow(opt.value)"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>
      </section>

      <!-- Text controls -->
      <template v-if="showTextOptions">
        <section class="prop-group">
          <div class="prop-label">Font family</div>
          <div class="seg-row">
            <button
              class="seg-btn"
              :class="{ active: activeFontFamily === 'hand' }"
              title="Hand-drawn"
              style="font-family: 'Patrick Hand', cursive; font-size: 16px"
              @click="setFontFamily('hand')"
            >
              Ag
            </button>
            <button
              class="seg-btn"
              :class="{ active: activeFontFamily === 'sans' }"
              title="Sans-serif"
              style="font-family: 'Inter', sans-serif; font-size: 13px; font-weight: 600"
              @click="setFontFamily('sans')"
            >
              Ag
            </button>
            <button
              class="seg-btn"
              :class="{ active: activeFontFamily === 'mono' }"
              title="Monospace"
              style="font-family: 'JetBrains Mono', monospace; font-size: 12px"
              @click="setFontFamily('mono')"
            >
              Ag
            </button>
          </div>
        </section>

        <section class="prop-group">
          <div class="prop-label">Font size</div>
          <div class="seg-row">
            <button class="seg-btn sm" :class="{ active: activeFontSize === 16 }" @click="setFontSize(16)">S</button>
            <button class="seg-btn sm" :class="{ active: activeFontSize === 22 }" @click="setFontSize(22)">M</button>
            <button class="seg-btn sm" :class="{ active: activeFontSize === 30 }" @click="setFontSize(30)">L</button>
            <button class="seg-btn sm" :class="{ active: activeFontSize === 42 }" @click="setFontSize(42)">XL</button>
          </div>
        </section>

        <section class="prop-group">
          <div class="prop-label">Text align</div>
          <div class="seg-row">
            <button class="seg-btn" :class="{ active: activeTextAlign === 'left' }" @click="setTextAlign('left')">
              <AlignLeft :size="15" />
            </button>
            <button class="seg-btn" :class="{ active: activeTextAlign === 'center' }" @click="setTextAlign('center')">
              <AlignCenter :size="15" />
            </button>
            <button class="seg-btn" :class="{ active: activeTextAlign === 'right' }" @click="setTextAlign('right')">
              <AlignRight :size="15" />
            </button>
          </div>
        </section>
      </template>

      <!-- Opacity -->
      <section class="prop-group">
        <div class="prop-label-row">
          <span class="prop-label">Opacity</span>
          <span class="prop-value">{{ activeOpacity }}%</span>
        </div>
        <input
          type="range"
          min="10"
          max="100"
          step="5"
          class="opacity-slider"
          :value="activeOpacity"
          @input="setOpacity"
          @change="commitOpacity"
        />
      </section>

      <!-- Actions for selected elements -->
      <template v-if="hasSelection">
        <div class="divider-h" />

        <section class="prop-group">
          <div class="prop-label">Layers</div>
          <div class="action-row">
            <button class="seg-btn" title="Send to back (Ctrl+Shift+[)" @click="store.sendToBack()">
              <ArrowDownToLine :size="15" />
            </button>
            <button class="seg-btn" title="Send backward (Ctrl+[)" @click="store.sendBackward()">
              <ArrowDown :size="15" />
            </button>
            <button class="seg-btn" title="Bring forward (Ctrl+])" @click="store.bringForward()">
              <ArrowUp :size="15" />
            </button>
            <button class="seg-btn" title="Bring to front (Ctrl+Shift+])" @click="store.bringToFront()">
              <ArrowUpToLine :size="15" />
            </button>
          </div>
        </section>

        <section class="prop-group">
          <div class="prop-label">Actions</div>
          <div class="action-row">
            <button class="seg-btn" title="Duplicate (Ctrl+D)" @click="store.duplicateSelected()">
              <Copy :size="15" />
            </button>
            <button class="seg-btn" title="Flip horizontal" @click="store.flipSelected('horizontal')">
              <FlipHorizontal2 :size="15" />
            </button>
            <button class="seg-btn" title="Flip vertical" @click="store.flipSelected('vertical')">
              <FlipVertical2 :size="15" />
            </button>
            <button class="seg-btn danger" title="Delete (Del)" @click="store.deleteSelected()">
              <Trash2 :size="15" />
            </button>
          </div>
          <div v-if="canGroup || canUngroup" class="action-row" style="margin-top: 6px">
            <button v-if="canGroup" class="seg-btn wide" title="Group (Ctrl+G)" @click="store.groupSelected()">
              <Group :size="14" />
              <span>Group</span>
            </button>
            <button v-if="canUngroup" class="seg-btn wide" title="Ungroup (Ctrl+Shift+G)" @click="store.ungroupSelected()">
              <Ungroup :size="14" />
              <span>Ungroup</span>
            </button>
          </div>
        </section>
      </template>
    </aside>
  </Transition>
</template>

<style scoped>
.style-panel {
  position: absolute;
  top: 72px;
  left: 14px;
  z-index: 25;
  width: 220px;
  max-height: calc(100vh - 148px);
  overflow-y: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 11px;
}

.prop-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.prop-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.prop-label {
  font-size: 11px;
  font-weight: 500;
  color: var(--text-secondary);
  letter-spacing: 0.01em;
}

.prop-value {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--text-muted);
}

.swatch-row {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  align-items: center;
}

.swatch.default-stroke {
  background: linear-gradient(135deg, #1e1e1e 50%, #f1f3f5 50%);
}

.swatch {
  position: relative;
  width: 18px;
  height: 18px;
  border-radius: 5px;
  border: 1px solid rgba(0, 0, 0, 0.14);
  transition: transform 0.1s ease, box-shadow 0.1s ease;
}

[data-theme='dark'] .swatch {
  border-color: rgba(255, 255, 255, 0.18);
}

.swatch:hover {
  transform: scale(1.12);
}

.swatch.active {
  box-shadow: 0 0 0 2px var(--surface-bg), 0 0 0 3.5px var(--color-primary);
}

.swatch.transparent {
  background-image: linear-gradient(45deg, #ccc 25%, transparent 25%),
    linear-gradient(-45deg, #ccc 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #ccc 75%),
    linear-gradient(-45deg, transparent 75%, #ccc 75%);
  background-size: 8px 8px;
  background-position: 0 0, 0 4px, 4px -4px, -4px 0;
}

.color-picker-swatch {
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  overflow: hidden;
  background: conic-gradient(from 0deg, #ff6b6b, #ffd43b, #69db7c, #4dabf7, #9775fa, #ff6b6b);
}

.color-picker-swatch input {
  opacity: 0;
  width: 100%;
  height: 100%;
  cursor: pointer;
}

.seg-row,
.action-row {
  display: flex;
  gap: 5px;
}

.seg-row.compact {
  flex: 1;
  gap: 3px;
}

.arrow-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.mini-label {
  font-size: 10px;
  color: var(--text-muted);
  width: 28px;
  flex-shrink: 0;
}

.seg-btn {
  flex: 1;
  height: 30px;
  border-radius: 7px;
  background: var(--surface-subtle);
  color: var(--text-primary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 500;
  transition: background-color 0.12s ease, color 0.12s ease;
}

.seg-btn.sm {
  height: 26px;
  font-size: 11px;
}

.seg-btn.wide {
  padding: 0 8px;
  font-size: 11.5px;
}

.seg-btn:hover {
  background: var(--surface-hover);
}

.seg-btn.active {
  background: var(--surface-active);
  color: var(--color-primary-soft-text);
}

.seg-btn.danger:hover {
  background: var(--color-danger-soft);
  color: var(--color-danger);
}

.line-sample {
  display: block;
  width: 18px;
  border-radius: 999px;
  background: currentColor;
}

.opacity-slider {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 4px;
  border-radius: 999px;
  background: var(--surface-border);
  outline: none;
  cursor: pointer;
}

.opacity-slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--color-primary);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
  cursor: pointer;
}

.opacity-slider::-moz-range-thumb {
  width: 14px;
  height: 14px;
  border: none;
  border-radius: 50%;
  background: var(--color-primary);
  cursor: pointer;
}

.panel-enter-active,
.panel-leave-active {
  transition: opacity 0.16s ease, transform 0.16s ease;
}
.panel-enter-from,
.panel-leave-to {
  opacity: 0;
  transform: translateX(-8px);
}

@media (max-width: 720px) {
  .style-panel {
    display: none;
  }
}
</style>
