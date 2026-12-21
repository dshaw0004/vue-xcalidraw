import rough from 'roughjs'
import type { Drawable, Options as RoughOptions } from 'roughjs/bin/core'
import getStroke from 'perfect-freehand'
import type {
  AppState,
  Arrowhead,
  CanvasElement,
  FreedrawElement,
  LinearElement,
  Point,
  ShapeElement,
  TextElement,
  Theme,
} from '../types/canvas'
import { FONT_FAMILY_MAP, resolveStrokeColor } from '../types/canvas'
import {
  getCommonBounds,
  getElementCenter,
  getSelectionHandles,
  getShapeLabelInnerRect,
  normalizeBounds,
  wrapTextLines,
} from './geometry'

const generator = rough.generator()

interface CacheEntry {
  version: number
  theme: Theme
  drawables: Drawable[]
}

const drawableCache = new Map<string, CacheEntry>()
const imageCache = new Map<string, HTMLImageElement>()
let onImageLoadCallback: (() => void) | null = null

export function setOnImageLoad(cb: () => void) {
  onImageLoadCallback = cb
}

export function clearRendererCache() {
  drawableCache.clear()
}

function getStrokeDash(style: CanvasElement['strokeStyle'], width: number): number[] | undefined {
  if (style === 'dashed') return [width * 4 + 4, width * 2 + 4]
  if (style === 'dotted') return [Math.max(1.5, width * 0.8), width * 2 + 3]
  return undefined
}

function buildRoughOptions(el: CanvasElement, theme: Theme): RoughOptions {
  const hasFill = el.backgroundColor !== 'transparent'
  const isRough = el.roughness > 0
  return {
    seed: el.seed,
    roughness: el.roughness,
    bowing: isRough ? 1 : 0,
    stroke: resolveStrokeColor(el.strokeColor, theme),
    strokeWidth: el.strokeWidth,
    strokeLineDash: getStrokeDash(el.strokeStyle, el.strokeWidth),
    fill: hasFill ? el.backgroundColor : undefined,
    fillStyle: hasFill ? el.fillStyle : undefined,
    fillWeight: el.fillStyle === 'solid' ? el.strokeWidth : Math.max(0.8, el.strokeWidth * 0.6),
    hachureGap: Math.max(6, el.strokeWidth * 3.5),
    hachureAngle: -41,
    disableMultiStroke: el.strokeStyle !== 'solid' || el.roughness === 0,
  }
}

function roundedRectPath(x: number, y: number, w: number, h: number, r: number): string {
  const rad = Math.min(r, w / 2, h / 2)
  if (rad <= 0) {
    return `M ${x} ${y} H ${x + w} V ${y + h} H ${x} Z`
  }
  return [
    `M ${x + rad} ${y}`,
    `H ${x + w - rad}`,
    `Q ${x + w} ${y} ${x + w} ${y + rad}`,
    `V ${y + h - rad}`,
    `Q ${x + w} ${y + h} ${x + w - rad} ${y + h}`,
    `H ${x + rad}`,
    `Q ${x} ${y + h} ${x} ${y + h - rad}`,
    `V ${y + rad}`,
    `Q ${x} ${y} ${x + rad} ${y}`,
    'Z',
  ].join(' ')
}

function diamondPath(x: number, y: number, w: number, h: number, round: boolean): string {
  const cx = x + w / 2
  const cy = y + h / 2
  if (!round) {
    return `M ${cx} ${y} L ${x + w} ${cy} L ${cx} ${y + h} L ${x} ${cy} Z`
  }
  const f = 0.14
  const dx = w * f
  const dy = h * f
  return [
    `M ${cx - dx * 0.5} ${y + dy * 0.5}`,
    `Q ${cx} ${y} ${cx + dx * 0.5} ${y + dy * 0.5}`,
    `L ${x + w - dx * 0.5} ${cy - dy * 0.5}`,
    `Q ${x + w} ${cy} ${x + w - dx * 0.5} ${cy + dy * 0.5}`,
    `L ${cx + dx * 0.5} ${y + h - dy * 0.5}`,
    `Q ${cx} ${y + h} ${cx - dx * 0.5} ${y + h - dy * 0.5}`,
    `L ${x + dx * 0.5} ${cy + dy * 0.5}`,
    `Q ${x} ${cy} ${x + dx * 0.5} ${cy - dy * 0.5}`,
    'Z',
  ].join(' ')
}

function quadCurvePath(p0: Point, p1: Point, p2: Point): string {
  return `M ${p0.x} ${p0.y} Q ${p1.x} ${p1.y} ${p2.x} ${p2.y}`
}

function generateDrawables(el: CanvasElement, theme: Theme): Drawable[] {
  const opts = buildRoughOptions(el, theme)

  if (el.type === 'rectangle') {
    const w = Math.max(el.width, 0.5)
    const h = Math.max(el.height, 0.5)
    if (el.roundness === 'round') {
      const r = Math.min(Math.min(w, h) * 0.18, 28)
      return [generator.path(roundedRectPath(0, 0, w, h, r), opts)]
    }
    return [generator.rectangle(0, 0, w, h, opts)]
  }

  if (el.type === 'diamond') {
    const w = Math.max(el.width, 0.5)
    const h = Math.max(el.height, 0.5)
    return [generator.path(diamondPath(0, 0, w, h, el.roundness === 'round'), opts)]
  }

  if (el.type === 'ellipse') {
    const w = Math.max(el.width, 0.5)
    const h = Math.max(el.height, 0.5)
    return [generator.ellipse(w / 2, h / 2, w, h, opts)]
  }

  if (el.type === 'line' || el.type === 'arrow') {
    if (el.points.length < 2) return []
    const lineOpts: RoughOptions = { ...opts, fill: undefined }
    if (el.points.length === 2) {
      const [a, b] = el.points
      return [generator.line(a.x, a.y, b.x, b.y, lineOpts)]
    }
    if (el.points.length === 3 && el.roundness === 'round') {
      const [a, cp, b] = el.points
      return [generator.path(quadCurvePath(a, cp, b), lineOpts)]
    }
    const tuples: [number, number][] = el.points.map((p) => [p.x, p.y])
    return [generator.linearPath(tuples, lineOpts)]
  }

  return []
}

function getElementDrawables(el: CanvasElement, theme: Theme): Drawable[] {
  const cached = drawableCache.get(el.id)
  if (cached && cached.version === el.version && cached.theme === theme) {
    return cached.drawables
  }
  const drawables = generateDrawables(el, theme)
  drawableCache.set(el.id, { version: el.version, theme, drawables })
  return drawables
}

function getSvgPathFromStroke(stroke: number[][]): string {
  if (!stroke.length) return ''
  const d = stroke.reduce(
    (acc, [x0, y0], i, arr) => {
      const [x1, y1] = arr[(i + 1) % arr.length]
      acc.push(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2)
      return acc
    },
    ['M', ...stroke[0], 'Q'] as (string | number)[]
  )
  d.push('Z')
  return d.join(' ')
}

function getFreedrawSvgPath(el: FreedrawElement): string {
  if (el.points.length === 0) return ''
  const pts =
    el.points.length === 1
      ? [
          [el.points[0].x, el.points[0].y],
          [el.points[0].x + 0.1, el.points[0].y + 0.1],
        ]
      : el.points.map((p, i) => [p.x, p.y, el.pressures?.[i] ?? 0.5])

  const stroke = getStroke(pts, {
    size: Math.max(2, el.strokeWidth * 2.2),
    thinning: 0.45,
    smoothing: 0.55,
    streamline: 0.45,
    simulatePressure: !el.pressures,
  })
  return getSvgPathFromStroke(stroke)
}

function getArrowheadEndpoints(el: LinearElement): {
  startAngle: number
  endAngle: number
  startPt: Point
  endPt: Point
} | null {
  const pts = el.points
  if (pts.length < 2) return null
  const startPt = pts[0]
  const endPt = pts[pts.length - 1]
  // Tangent for quadratic curve at t=0 is p1-p0, at t=1 is p2-p1
  const startNext = pts[1]
  const endPrev = pts[pts.length - 2]
  const startAngle = Math.atan2(startPt.y - startNext.y, startPt.x - startNext.x)
  const endAngle = Math.atan2(endPt.y - endPrev.y, endPt.x - endPrev.x)
  return { startAngle, endAngle, startPt, endPt }
}

function drawArrowheadCanvas(
  ctx: CanvasRenderingContext2D,
  tip: Point,
  angle: number,
  kind: Arrowhead,
  strokeWidth: number,
  color: string
) {
  if (kind === 'none') return
  const size = Math.max(11, strokeWidth * 4 + 5)
  ctx.save()
  ctx.translate(tip.x, tip.y)
  ctx.rotate(angle)
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = strokeWidth
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.setLineDash([])

  if (kind === 'arrow') {
    const spread = Math.PI / 6.2
    ctx.beginPath()
    ctx.moveTo(-Math.cos(spread) * size, -Math.sin(spread) * size)
    ctx.lineTo(0, 0)
    ctx.lineTo(-Math.cos(spread) * size, Math.sin(spread) * size)
    ctx.stroke()
  } else if (kind === 'triangle') {
    const spread = Math.PI / 6
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(-Math.cos(spread) * size, -Math.sin(spread) * size)
    ctx.lineTo(-Math.cos(spread) * size, Math.sin(spread) * size)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  } else if (kind === 'dot') {
    ctx.beginPath()
    ctx.arc(-size * 0.28, 0, Math.max(3.5, strokeWidth * 1.9), 0, Math.PI * 2)
    ctx.fill()
  } else if (kind === 'bar') {
    ctx.beginPath()
    ctx.moveTo(0, -size * 0.48)
    ctx.lineTo(0, size * 0.48)
    ctx.stroke()
  }

  ctx.restore()
}

function drawTextCanvas(ctx: CanvasRenderingContext2D, el: TextElement, theme: Theme) {
  const lines = el.text.split('\n')
  ctx.font = `${el.fontSize}px ${FONT_FAMILY_MAP[el.fontFamily]}`
  ctx.fillStyle = resolveStrokeColor(el.strokeColor, theme)
  ctx.textBaseline = 'top'
  ctx.textAlign = el.textAlign

  const linePx = el.fontSize * el.lineHeight
  let anchorX = 4
  if (el.textAlign === 'center') anchorX = el.width / 2
  else if (el.textAlign === 'right') anchorX = el.width - 4

  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], anchorX, 2 + i * linePx)
  }
}

function drawShapeLabelCanvas(ctx: CanvasRenderingContext2D, el: ShapeElement, theme: Theme) {
  if (!el.label) return
  const fontSize = el.labelFontSize ?? 20
  const fontFamily = el.labelFontFamily ?? 'hand'
  const align = el.labelAlign ?? 'center'
  const lineHeight = 1.25
  const inner = getShapeLabelInnerRect(el)
  const lines = wrapTextLines(el.label, inner.width, fontSize, fontFamily)
  const linePx = fontSize * lineHeight
  const totalH = lines.length * linePx
  const startY = inner.y + (inner.height - totalH) / 2

  ctx.save()
  ctx.font = `${fontSize}px ${FONT_FAMILY_MAP[fontFamily]}`
  ctx.fillStyle = resolveStrokeColor(el.strokeColor, theme)
  ctx.textBaseline = 'top'
  ctx.textAlign = align

  let anchorX = inner.x + inner.width / 2
  if (align === 'left') anchorX = inner.x
  else if (align === 'right') anchorX = inner.x + inner.width

  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], anchorX, startY + i * linePx)
  }
  ctx.restore()
}

function getCachedImage(dataUrl: string): HTMLImageElement | null {
  let img = imageCache.get(dataUrl)
  if (!img) {
    img = new Image()
    img.onload = () => {
      onImageLoadCallback?.()
    }
    img.src = dataUrl
    imageCache.set(dataUrl, img)
  }
  return img.complete && img.naturalWidth > 0 ? img : null
}

function drawElementOnCanvas(
  ctx: CanvasRenderingContext2D,
  rc: ReturnType<typeof rough.canvas>,
  el: CanvasElement,
  isPendingErase: boolean,
  isEditingText: boolean,
  theme: Theme
) {
  if (el.isDeleted) return
  if (el.type === 'text' && isEditingText) return

  const stroke = resolveStrokeColor(el.strokeColor, theme)

  ctx.save()
  const baseAlpha = el.opacity / 100
  ctx.globalAlpha = isPendingErase ? baseAlpha * 0.28 : baseAlpha

  const center = getElementCenter(el)
  if (el.angle) {
    ctx.translate(center.x, center.y)
    ctx.rotate(el.angle)
    ctx.translate(-center.x, -center.y)
  }
  ctx.translate(el.x, el.y)

  if (el.type === 'freedraw') {
    const pathStr = getFreedrawSvgPath(el)
    if (pathStr) {
      const p2d = new Path2D(pathStr)
      ctx.fillStyle = stroke
      ctx.fill(p2d)
    }
  } else if (el.type === 'text') {
    drawTextCanvas(ctx, el, theme)
  } else if (el.type === 'image') {
    const img = getCachedImage(el.dataUrl)
    if (img) {
      ctx.drawImage(img, 0, 0, el.width, el.height)
    } else {
      ctx.fillStyle = 'rgba(134, 142, 150, 0.15)'
      ctx.fillRect(0, 0, el.width, el.height)
      ctx.strokeStyle = '#adb5bd'
      ctx.strokeRect(0, 0, el.width, el.height)
    }
  } else {
    const drawables = getElementDrawables(el, theme)
    for (const d of drawables) {
      rc.draw(d)
    }
    if (
      (el.type === 'rectangle' || el.type === 'diamond' || el.type === 'ellipse') &&
      el.label &&
      !isEditingText
    ) {
      drawShapeLabelCanvas(ctx, el, theme)
    }
    if (el.type === 'line' || el.type === 'arrow') {
      const ends = getArrowheadEndpoints(el)
      if (ends) {
        drawArrowheadCanvas(
          ctx,
          ends.startPt,
          ends.startAngle,
          el.startArrowhead,
          el.strokeWidth,
          stroke
        )
        drawArrowheadCanvas(
          ctx,
          ends.endPt,
          ends.endAngle,
          el.endArrowhead,
          el.strokeWidth,
          stroke
        )
      }
    }
  }

  ctx.restore()
}

function drawGrid(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  appState: AppState
) {
  const { gridSize, zoom, scrollX, scrollY, theme } = appState
  const step = gridSize * zoom
  if (step < 8) return

  const startX = ((scrollX % step) + step) % step
  const startY = ((scrollY % step) + step) % step
  const isDark = theme === 'dark'

  ctx.save()
  ctx.fillStyle = isDark ? 'rgba(255, 255, 255, 0.11)' : 'rgba(30, 30, 30, 0.12)'
  const radius = Math.max(0.85, Math.min(1.5, zoom * 1.1))

  for (let x = startX; x < width; x += step) {
    for (let y = startY; y < height; y += step) {
      ctx.beginPath()
      ctx.arc(x, y, radius, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.restore()
}

function drawBindingHighlight(
  ctx: CanvasRenderingContext2D,
  el: CanvasElement,
  zoom: number,
  theme: AppState['theme']
) {
  const center = getElementCenter(el)
  const pad = 7 / zoom
  const color = theme === 'dark' ? 'rgba(140, 137, 255, 0.72)' : 'rgba(105, 101, 219, 0.65)'
  const fill = theme === 'dark' ? 'rgba(140, 137, 255, 0.12)' : 'rgba(105, 101, 219, 0.08)'

  ctx.save()
  if (el.angle) {
    ctx.translate(center.x, center.y)
    ctx.rotate(el.angle)
    ctx.translate(-center.x, -center.y)
  }
  ctx.strokeStyle = color
  ctx.fillStyle = fill
  ctx.lineWidth = 2 / zoom
  ctx.setLineDash([])

  if (el.type === 'ellipse') {
    ctx.beginPath()
    ctx.ellipse(
      el.x + el.width / 2,
      el.y + el.height / 2,
      el.width / 2 + pad,
      el.height / 2 + pad,
      0,
      0,
      Math.PI * 2
    )
    ctx.fill()
    ctx.stroke()
  } else if (el.type === 'diamond') {
    const cx = el.x + el.width / 2
    const cy = el.y + el.height / 2
    ctx.beginPath()
    ctx.moveTo(cx, el.y - pad)
    ctx.lineTo(el.x + el.width + pad, cy)
    ctx.lineTo(cx, el.y + el.height + pad)
    ctx.lineTo(el.x - pad, cy)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  } else {
    ctx.beginPath()
    ctx.roundRect(el.x - pad, el.y - pad, el.width + pad * 2, el.height + pad * 2, 8 / zoom)
    ctx.fill()
    ctx.stroke()
  }
  ctx.restore()
}

function drawSelectionOverlay(
  ctx: CanvasRenderingContext2D,
  selected: CanvasElement[],
  zoom: number,
  theme: AppState['theme']
) {
  if (selected.length === 0) return

  const accent = theme === 'dark' ? '#8c89ff' : '#6965db'
  const handleFill = theme === 'dark' ? '#1e1e24' : '#ffffff'

  ctx.save()
  ctx.strokeStyle = accent
  ctx.lineWidth = 1.5 / zoom

  // Single linear element: draw subtle dashed endpoints & handles only
  if (selected.length === 1 && (selected[0].type === 'line' || selected[0].type === 'arrow')) {
    const handles = getSelectionHandles(selected, zoom)
    const r = 5.5 / zoom
    for (const h of handles) {
      ctx.beginPath()
      if (h.type === 'mid') {
        ctx.arc(h.x, h.y, r * 0.85, 0, Math.PI * 2)
        ctx.fillStyle = accent
        ctx.fill()
        ctx.strokeStyle = handleFill
        ctx.lineWidth = 1.5 / zoom
        ctx.stroke()
      } else {
        ctx.arc(h.x, h.y, r, 0, Math.PI * 2)
        ctx.fillStyle = handleFill
        ctx.fill()
        ctx.strokeStyle = accent
        ctx.lineWidth = 1.8 / zoom
        ctx.stroke()
      }
    }
    ctx.restore()
    return
  }

  // If multiple elements selected, draw subtle outline around each individual element
  if (selected.length > 1) {
    ctx.save()
    ctx.setLineDash([4 / zoom, 3 / zoom])
    ctx.lineWidth = 1 / zoom
    ctx.strokeStyle = theme === 'dark' ? 'rgba(140,137,255,0.55)' : 'rgba(105,101,219,0.5)'
    for (const el of selected) {
      const c = getElementCenter(el)
      ctx.save()
      if (el.angle) {
        ctx.translate(c.x, c.y)
        ctx.rotate(el.angle)
        ctx.translate(-c.x, -c.y)
      }
      const p = 3 / zoom
      ctx.strokeRect(el.x - p, el.y - p, el.width + p * 2, el.height + p * 2)
      ctx.restore()
    }
    ctx.restore()
  }

  // Common bounding box
  const bounds = getCommonBounds(selected)
  if (!bounds) {
    ctx.restore()
    return
  }

  const pad = 6 / zoom
  const bx = bounds.x - pad
  const by = bounds.y - pad
  const bw = bounds.width + pad * 2
  const bh = bounds.height + pad * 2
  const angle = selected.length === 1 ? selected[0].angle : 0
  const center = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }

  ctx.save()
  if (angle) {
    ctx.translate(center.x, center.y)
    ctx.rotate(angle)
    ctx.translate(-center.x, -center.y)
  }

  ctx.strokeStyle = accent
  ctx.lineWidth = 1.5 / zoom
  ctx.strokeRect(bx, by, bw, bh)

  // Rotation stem
  const rotY = by - 26 / zoom
  ctx.beginPath()
  ctx.moveTo(bx + bw / 2, by)
  ctx.lineTo(bx + bw / 2, rotY)
  ctx.stroke()
  ctx.restore()

  // Handles in world coordinates (already rotated by getSelectionHandles)
  const handles = getSelectionHandles(selected, zoom)
  const hs = 8 / zoom
  for (const h of handles) {
    ctx.save()
    ctx.fillStyle = handleFill
    ctx.strokeStyle = accent
    ctx.lineWidth = 1.6 / zoom
    if (h.type === 'rotate') {
      ctx.beginPath()
      ctx.arc(h.x, h.y, 4.8 / zoom, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    } else {
      ctx.translate(h.x, h.y)
      if (angle) ctx.rotate(angle)
      ctx.beginPath()
      ctx.roundRect(-hs / 2, -hs / 2, hs, hs, 2 / zoom)
      ctx.fill()
      ctx.stroke()
    }
    ctx.restore()
  }

  ctx.restore()
}

export function renderScene(
  canvas: HTMLCanvasElement,
  elements: CanvasElement[],
  appState: AppState,
  viewWidth: number,
  viewHeight: number
) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const dpr = window.devicePixelRatio || 1
  const targetW = Math.round(viewWidth * dpr)
  const targetH = Math.round(viewHeight * dpr)
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW
    canvas.height = targetH
  }

  ctx.save()
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  // Canvas background
  ctx.fillStyle = appState.canvasBackground
  ctx.fillRect(0, 0, viewWidth, viewHeight)

  // Optional dot grid
  if (appState.showGrid) {
    drawGrid(ctx, viewWidth, viewHeight, appState)
  }

  // Transform to world space
  ctx.save()
  ctx.translate(appState.scrollX, appState.scrollY)
  ctx.scale(appState.zoom, appState.zoom)

  const rc = rough.canvas(canvas)
  const pendingSet = new Set(appState.pendingErasedIds)

  for (const el of elements) {
    drawElementOnCanvas(
      ctx,
      rc,
      el,
      pendingSet.has(el.id),
      el.id === appState.editingTextId,
      appState.theme
    )
  }

  // Suggested arrow binding target highlight
  if (appState.suggestedBindingId) {
    const target = elements.find((e) => !e.isDeleted && e.id === appState.suggestedBindingId)
    if (target) {
      drawBindingHighlight(ctx, target, appState.zoom, appState.theme)
    }
  }

  // Selection overlay (hide while editing text)
  if (!appState.editingTextId && appState.selectedIds.length > 0) {
    const selectedSet = new Set(appState.selectedIds)
    const selectedEls = elements.filter((e) => !e.isDeleted && selectedSet.has(e.id))
    drawSelectionOverlay(ctx, selectedEls, appState.zoom, appState.theme)
  }

  // Marquee selection rectangle
  if (appState.marquee) {
    const m = normalizeBounds(
      appState.marquee.startX,
      appState.marquee.startY,
      appState.marquee.currentX,
      appState.marquee.currentY
    )
    ctx.save()
    ctx.fillStyle =
      appState.theme === 'dark' ? 'rgba(140, 137, 255, 0.14)' : 'rgba(105, 101, 219, 0.1)'
    ctx.strokeStyle = appState.theme === 'dark' ? '#8c89ff' : '#6965db'
    ctx.lineWidth = 1.2 / appState.zoom
    ctx.fillRect(m.x, m.y, m.width, m.height)
    ctx.strokeRect(m.x, m.y, m.width, m.height)
    ctx.restore()
  }

  ctx.restore()
  ctx.restore()
}

export function renderExportCanvas(
  elements: CanvasElement[],
  options: {
    background: string | null
    padding: number
    scale: number
    theme?: Theme
  }
): HTMLCanvasElement {
  const theme = options.theme ?? 'light'
  const active = elements.filter((e) => !e.isDeleted)
  const bounds = getCommonBounds(active)
  const pad = options.padding
  const width = bounds ? Math.max(100, bounds.width + pad * 2) : 800
  const height = bounds ? Math.max(100, bounds.height + pad * 2) : 600
  const offsetX = bounds ? -bounds.x + pad : 0
  const offsetY = bounds ? -bounds.y + pad : 0

  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(width * options.scale)
  canvas.height = Math.ceil(height * options.scale)

  const ctx = canvas.getContext('2d')!
  ctx.scale(options.scale, options.scale)

  if (options.background) {
    ctx.fillStyle = options.background
    ctx.fillRect(0, 0, width, height)
  }

  ctx.translate(offsetX, offsetY)
  const rc = rough.canvas(canvas)

  for (const el of active) {
    drawElementOnCanvas(ctx, rc, el, false, false, theme)
  }

  return canvas
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function buildArrowheadSvg(
  tip: Point,
  angle: number,
  kind: Arrowhead,
  strokeWidth: number,
  color: string
): string {
  if (kind === 'none') return ''
  const size = Math.max(11, strokeWidth * 4 + 5)
  const deg = (angle * 180) / Math.PI
  const transform = `translate(${tip.x.toFixed(2)}, ${tip.y.toFixed(2)}) rotate(${deg.toFixed(2)})`

  if (kind === 'arrow') {
    const spread = Math.PI / 6.2
    const x1 = (-Math.cos(spread) * size).toFixed(2)
    const y1 = (-Math.sin(spread) * size).toFixed(2)
    const y2 = (Math.sin(spread) * size).toFixed(2)
    return `<path d="M ${x1} ${y1} L 0 0 L ${x1} ${y2}" transform="${transform}" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round"/>`
  }
  if (kind === 'triangle') {
    const spread = Math.PI / 6
    const x1 = (-Math.cos(spread) * size).toFixed(2)
    const y1 = (-Math.sin(spread) * size).toFixed(2)
    const y2 = (Math.sin(spread) * size).toFixed(2)
    return `<path d="M 0 0 L ${x1} ${y1} L ${x1} ${y2} Z" transform="${transform}" fill="${color}" stroke="${color}" stroke-width="${strokeWidth}" stroke-linejoin="round"/>`
  }
  if (kind === 'dot') {
    const r = Math.max(3.5, strokeWidth * 1.9).toFixed(2)
    return `<circle cx="${(-size * 0.28).toFixed(2)}" cy="0" r="${r}" transform="${transform}" fill="${color}"/>`
  }
  if (kind === 'bar') {
    const h = (size * 0.48).toFixed(2)
    return `<line x1="0" y1="-${h}" x2="0" y2="${h}" transform="${transform}" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round"/>`
  }
  return ''
}

export function exportToSvgString(
  elements: CanvasElement[],
  options: {
    background: string | null
    padding: number
    theme?: Theme
  }
): string {
  const theme = options.theme ?? 'light'
  const active = elements.filter((e) => !e.isDeleted)
  const bounds = getCommonBounds(active)
  const pad = options.padding
  const width = bounds ? Math.max(100, Math.ceil(bounds.width + pad * 2)) : 800
  const height = bounds ? Math.max(100, Math.ceil(bounds.height + pad * 2)) : 600
  const offsetX = bounds ? -bounds.x + pad : 0
  const offsetY = bounds ? -bounds.y + pad : 0

  const svgNs = 'http://www.w3.org/2000/svg'
  const svgDoc = document.createElementNS(svgNs, 'svg')
  svgDoc.setAttribute('xmlns', svgNs)
  svgDoc.setAttribute('viewBox', `0 0 ${width} ${height}`)
  svgDoc.setAttribute('width', String(width))
  svgDoc.setAttribute('height', String(height))

  const rsvg = rough.svg(svgDoc)
  const parts: string[] = []

  if (options.background) {
    parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="${options.background}"/>`)
  }

  parts.push(`<g transform="translate(${offsetX.toFixed(2)}, ${offsetY.toFixed(2)})">`)

  for (const el of active) {
    const center = getElementCenter(el)
    const rot = el.angle
      ? `rotate(${((el.angle * 180) / Math.PI).toFixed(2)} ${center.x.toFixed(2)} ${center.y.toFixed(2)}) `
      : ''
    const opacity = el.opacity < 100 ? ` opacity="${(el.opacity / 100).toFixed(2)}"` : ''
    parts.push(`<g transform="${rot}translate(${el.x.toFixed(2)}, ${el.y.toFixed(2)})"${opacity}>`)

    const stroke = resolveStrokeColor(el.strokeColor, theme)
    if (el.type === 'freedraw') {
      const d = getFreedrawSvgPath(el)
      if (d) {
        parts.push(`<path d="${d}" fill="${stroke}" stroke="none"/>`)
      }
    } else if (el.type === 'text') {
      const lines = el.text.split('\n')
      const fontFamily = FONT_FAMILY_MAP[el.fontFamily]
      const anchor =
        el.textAlign === 'center' ? 'middle' : el.textAlign === 'right' ? 'end' : 'start'
      const xPos =
        el.textAlign === 'center' ? el.width / 2 : el.textAlign === 'right' ? el.width - 4 : 4
      const linePx = el.fontSize * el.lineHeight
      lines.forEach((line, i) => {
        const yPos = 2 + i * linePx + el.fontSize * 0.85
        parts.push(
          `<text x="${xPos.toFixed(2)}" y="${yPos.toFixed(2)}" font-family="${escapeXml(
            fontFamily
          )}" font-size="${el.fontSize}" fill="${stroke}" text-anchor="${anchor}" xml:space="preserve">${escapeXml(
            line
          )}</text>`
        )
      })
    } else if (el.type === 'image') {
      parts.push(
        `<image href="${el.dataUrl}" x="0" y="0" width="${el.width.toFixed(2)}" height="${el.height.toFixed(
          2
        )}" preserveAspectRatio="none"/>`
      )
    } else {
      const drawables = getElementDrawables(el as ShapeElement | LinearElement, theme)
      for (const d of drawables) {
        const node = rsvg.draw(d)
        parts.push(node.outerHTML)
      }
      if (
        (el.type === 'rectangle' || el.type === 'diamond' || el.type === 'ellipse') &&
        el.label
      ) {
        const fontSize = el.labelFontSize ?? 20
        const fontFamily = el.labelFontFamily ?? 'hand'
        const align = el.labelAlign ?? 'center'
        const lineHeight = 1.25
        const inner = getShapeLabelInnerRect(el)
        const lines = wrapTextLines(el.label, inner.width, fontSize, fontFamily)
        const linePx = fontSize * lineHeight
        const totalH = lines.length * linePx
        const startY = inner.y + (inner.height - totalH) / 2
        const anchor = align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start'
        const xPos =
          align === 'center'
            ? inner.x + inner.width / 2
            : align === 'right'
            ? inner.x + inner.width
            : inner.x
        lines.forEach((line, i) => {
          const yPos = startY + i * linePx + fontSize * 0.85
          parts.push(
            `<text x="${xPos.toFixed(2)}" y="${yPos.toFixed(2)}" font-family="${escapeXml(
              FONT_FAMILY_MAP[fontFamily]
            )}" font-size="${fontSize}" fill="${stroke}" text-anchor="${anchor}" xml:space="preserve">${escapeXml(
              line
            )}</text>`
          )
        })
      }
      if (el.type === 'line' || el.type === 'arrow') {
        const ends = getArrowheadEndpoints(el)
        if (ends) {
          parts.push(
            buildArrowheadSvg(
              ends.startPt,
              ends.startAngle,
              el.startArrowhead,
              el.strokeWidth,
              stroke
            )
          )
          parts.push(
            buildArrowheadSvg(
              ends.endPt,
              ends.endAngle,
              el.endArrowhead,
              el.strokeWidth,
              stroke
            )
          )
        }
      }
    }

    parts.push('</g>')
  }

  parts.push('</g>')

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`,
    '<defs><style>@import url("https://fonts.googleapis.com/css2?family=Inter:wght@400;500&amp;family=JetBrains+Mono&amp;family=Patrick+Hand&amp;display=swap");</style></defs>',
    ...parts,
    '</svg>',
  ].join('\n')
}
