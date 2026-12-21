export type ToolType =
  | 'selection'
  | 'hand'
  | 'rectangle'
  | 'diamond'
  | 'ellipse'
  | 'arrow'
  | 'line'
  | 'freedraw'
  | 'text'
  | 'image'
  | 'eraser'

export type ElementType =
  | 'rectangle'
  | 'diamond'
  | 'ellipse'
  | 'line'
  | 'arrow'
  | 'freedraw'
  | 'text'
  | 'image'

export type FillStyle = 'hachure' | 'cross-hatch' | 'solid'
export type StrokeStyle = 'solid' | 'dashed' | 'dotted'
export type FontFamily = 'hand' | 'sans' | 'mono'
export type TextAlign = 'left' | 'center' | 'right'
export type Arrowhead = 'none' | 'arrow' | 'dot' | 'triangle' | 'bar'
export type Roundness = 'sharp' | 'round'
export type Theme = 'light' | 'dark'

export interface Point {
  x: number
  y: number
}

export interface Bounds {
  x: number
  y: number
  width: number
  height: number
}

export interface BaseElement {
  id: string
  type: ElementType
  x: number
  y: number
  width: number
  height: number
  angle: number // radians
  strokeColor: string
  backgroundColor: string
  fillStyle: FillStyle
  strokeWidth: number
  strokeStyle: StrokeStyle
  roughness: number // 0 = architect, 1 = artist, 2 = cartoonist
  roundness: Roundness
  opacity: number // 0 - 100
  seed: number
  groupIds: string[]
  isDeleted: boolean
  version: number
}

export interface ShapeElement extends BaseElement {
  type: 'rectangle' | 'diamond' | 'ellipse'
  label?: string
  labelFontSize?: number
  labelFontFamily?: FontFamily
  labelAlign?: TextAlign
}

export interface ArrowBinding {
  elementId: string
  /** Normalized point within the target element (0..1, 0..1) if fixed */
  fixedPoint?: [number, number]
  /** Gap in world pixels between arrowhead tip and target border */
  gap: number
}

export interface LinearElement extends BaseElement {
  type: 'line' | 'arrow'
  /** Points relative to element (x, y) */
  points: Point[]
  startArrowhead: Arrowhead
  endArrowhead: Arrowhead
  startBinding?: ArrowBinding | null
  endBinding?: ArrowBinding | null
}

export interface FreedrawElement extends BaseElement {
  type: 'freedraw'
  /** Points relative to element (x, y) */
  points: Point[]
  pressures?: number[]
}

export interface TextElement extends BaseElement {
  type: 'text'
  text: string
  fontSize: number
  fontFamily: FontFamily
  textAlign: TextAlign
  lineHeight: number
}

export interface ImageElement extends BaseElement {
  type: 'image'
  dataUrl: string
  naturalWidth: number
  naturalHeight: number
  fileName?: string
}

export type CanvasElement =
  | ShapeElement
  | LinearElement
  | FreedrawElement
  | TextElement
  | ImageElement

export interface MarqueeState {
  startX: number
  startY: number
  currentX: number
  currentY: number
}

export interface AppState {
  tool: ToolType
  toolLocked: boolean
  presentationMode: boolean
  theme: Theme
  showGrid: boolean
  snapToGrid: boolean
  gridSize: number
  zoom: number
  scrollX: number
  scrollY: number
  canvasBackground: string
  selectedIds: string[]
  editingTextId: string | null
  pendingErasedIds: string[]
  suggestedBindingId: string | null
  marquee: MarqueeState | null
  // Default styles for new elements
  currentStrokeColor: string
  currentBackgroundColor: string
  currentFillStyle: FillStyle
  currentStrokeWidth: number
  currentStrokeStyle: StrokeStyle
  currentRoughness: number
  currentRoundness: Roundness
  currentOpacity: number
  currentFontFamily: FontFamily
  currentFontSize: number
  currentTextAlign: TextAlign
  currentStartArrowhead: Arrowhead
  currentEndArrowhead: Arrowhead
}

export type HandleType =
  | 'nw'
  | 'n'
  | 'ne'
  | 'e'
  | 'se'
  | 's'
  | 'sw'
  | 'w'
  | 'rotate'
  | 'start'
  | 'end'
  | 'mid'

export interface HistorySnapshot {
  elements: CanvasElement[]
  selectedIds: string[]
}

export interface ToastItem {
  id: number
  message: string
  kind?: 'info' | 'success' | 'error'
}

export const DEFAULT_STROKE_COLOR = 'default'
export const DEFAULT_INK_LIGHT = '#1e1e1e'
export const DEFAULT_INK_DARK = '#f1f3f5'

export function resolveStrokeColor(color: string, theme: Theme): string {
  if (color === DEFAULT_STROKE_COLOR) {
    return theme === 'dark' ? DEFAULT_INK_DARK : DEFAULT_INK_LIGHT
  }
  return color
}

export const STROKE_COLORS_LIGHT = [
  DEFAULT_STROKE_COLOR,
  '#1e1e1e',
  '#e03131',
  '#2f9e44',
  '#1971c2',
  '#f08c00',
  '#6741d9',
  '#0c8599',
  '#868e96',
]

export const STROKE_COLORS_DARK = [
  DEFAULT_STROKE_COLOR,
  '#f1f3f5',
  '#ff6b6b',
  '#69db7c',
  '#4dabf7',
  '#ffa94d',
  '#b197fc',
  '#3bc9db',
  '#adb5bd',
]

export const BG_COLORS_LIGHT = [
  'transparent',
  '#ffc9c9',
  '#b2f2bb',
  '#a5d8ff',
  '#ffec99',
  '#d0bfff',
  '#c5f6fa',
  '#e9ecef',
]

export const BG_COLORS_DARK = [
  'transparent',
  '#5c1a1a',
  '#1b4332',
  '#18364f',
  '#5c4314',
  '#3b2663',
  '#14444d',
  '#343a40',
]

export const CANVAS_BG_LIGHT = ['#ffffff', '#f8f9fa', '#f5f0e6', '#eef2ff']
export const CANVAS_BG_DARK = ['#121212', '#1a1b1e', '#1e2028', '#14191e']

export const FONT_FAMILY_MAP: Record<FontFamily, string> = {
  hand: '"Patrick Hand", "Architects Daughter", "Caveat", cursive',
  sans: '"Inter", system-ui, -apple-system, sans-serif',
  mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
}

export const DEFAULT_APP_STATE: AppState = {
  tool: 'selection',
  toolLocked: false,
  presentationMode: false,
  theme: 'light',
  showGrid: true,
  snapToGrid: false,
  gridSize: 20,
  zoom: 1,
  scrollX: 0,
  scrollY: 0,
  canvasBackground: '#ffffff',
  selectedIds: [],
  editingTextId: null,
  pendingErasedIds: [],
  suggestedBindingId: null,
  marquee: null,
  currentStrokeColor: DEFAULT_STROKE_COLOR,
  currentBackgroundColor: 'transparent',
  currentFillStyle: 'hachure',
  currentStrokeWidth: 2,
  currentStrokeStyle: 'solid',
  currentRoughness: 1,
  currentRoundness: 'round',
  currentOpacity: 100,
  currentFontFamily: 'hand',
  currentFontSize: 22,
  currentTextAlign: 'left',
  currentStartArrowhead: 'none',
  currentEndArrowhead: 'arrow',
}
