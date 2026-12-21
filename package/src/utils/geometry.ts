import type {
  Bounds,
  CanvasElement,
  FontFamily,
  FreedrawElement,
  HandleType,
  LinearElement,
  Point,
  TextElement,
} from '../types/canvas'
import { FONT_FAMILY_MAP } from '../types/canvas'

export function rotatePoint(point: Point, center: Point, angle: number): Point {
  if (angle === 0) return { x: point.x, y: point.y }
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const dx = point.x - center.x
  const dy = point.y - center.y
  return {
    x: center.x + dx * cos - dy * sin,
    y: center.y + dx * sin + dy * cos,
  }
}

export function getElementCenter(el: CanvasElement): Point {
  return {
    x: el.x + el.width / 2,
    y: el.y + el.height / 2,
  }
}

export function normalizeBounds(x1: number, y1: number, x2: number, y2: number): Bounds {
  const x = Math.min(x1, x2)
  const y = Math.min(y1, y2)
  return {
    x,
    y,
    width: Math.abs(x2 - x1),
    height: Math.abs(y2 - y1),
  }
}

export function getElementBounds(el: CanvasElement): Bounds {
  return {
    x: el.x,
    y: el.y,
    width: el.width,
    height: el.height,
  }
}

/** Returns the axis-aligned bounding box in world coordinates accounting for rotation. */
export function getElementAABB(el: CanvasElement): Bounds {
  if (!el.angle) {
    return {
      x: el.x,
      y: el.y,
      width: el.width,
      height: el.height,
    }
  }
  const center = getElementCenter(el)
  const corners = [
    { x: el.x, y: el.y },
    { x: el.x + el.width, y: el.y },
    { x: el.x + el.width, y: el.y + el.height },
    { x: el.x, y: el.y + el.height },
  ].map((p) => rotatePoint(p, center, el.angle))

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const c of corners) {
    if (c.x < minX) minX = c.x
    if (c.y < minY) minY = c.y
    if (c.x > maxX) maxX = c.x
    if (c.y > maxY) maxY = c.y
  }
  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
  }
}

export function getCommonBounds(elements: CanvasElement[]): Bounds | null {
  if (elements.length === 0) return null
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const el of elements) {
    const b = elements.length === 1 ? getElementBounds(el) : getElementAABB(el)
    if (b.x < minX) minX = b.x
    if (b.y < minY) minY = b.y
    if (b.x + b.width > maxX) maxX = b.x + b.width
    if (b.y + b.height > maxY) maxY = b.y + b.height
  }
  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
  }
}

/** Recalculates x, y, width, height and normalizes relative points for linear / freedraw elements. */
export function normalizePointsElement<T extends LinearElement | FreedrawElement>(el: T): T {
  if (el.points.length === 0) return el
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of el.points) {
    if (p.x < minX) minX = p.x
    if (p.y < minY) minY = p.y
    if (p.x > maxX) maxX = p.x
    if (p.y > maxY) maxY = p.y
  }
  const newX = el.x + minX
  const newY = el.y + minY
  const newPoints = el.points.map((p) => ({ x: p.x - minX, y: p.y - minY }))
  return {
    ...el,
    x: newX,
    y: newY,
    width: maxX - minX,
    height: maxY - minY,
    points: newPoints,
  }
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lenSq = dx * dx + dy * dy
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y)
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq
  t = Math.max(0, Math.min(1, t))
  const projX = a.x + t * dx
  const projY = a.y + t * dy
  return Math.hypot(p.x - projX, p.y - projY)
}

function pointOnQuadCurveDistance(p: Point, a: Point, cp: Point, b: Point): number {
  let minDist = Infinity
  const steps = 20
  let prev = a
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const mt = 1 - t
    const curr = {
      x: mt * mt * a.x + 2 * mt * t * cp.x + t * t * b.x,
      y: mt * mt * a.y + 2 * mt * t * cp.y + t * t * b.y,
    }
    const d = distanceToSegment(p, prev, curr)
    if (d < minDist) minDist = d
    prev = curr
  }
  return minDist
}

export function getLinearWorldPoints(el: LinearElement): Point[] {
  const center = getElementCenter(el)
  return el.points.map((p) =>
    rotatePoint({ x: el.x + p.x, y: el.y + p.y }, center, el.angle)
  )
}

/** Returns true if `worldPoint` lies inside (or on the border of) a rectangle, diamond, or ellipse regardless of fill. */
export function isPointInsideShape(
  worldPoint: Point,
  el: CanvasElement,
  zoom: number
): boolean {
  if (el.type !== 'rectangle' && el.type !== 'diamond' && el.type !== 'ellipse') {
    return false
  }
  const threshold = Math.max(6 / zoom, el.strokeWidth / 2 + 3 / zoom)
  const center = getElementCenter(el)
  const p = el.angle ? rotatePoint(worldPoint, center, -el.angle) : worldPoint
  const { x, y, width, height } = el

  if (el.type === 'rectangle') {
    return (
      p.x >= x - threshold &&
      p.x <= x + width + threshold &&
      p.y >= y - threshold &&
      p.y <= y + height + threshold
    )
  }

  if (el.type === 'diamond') {
    const cx = x + width / 2
    const cy = y + height / 2
    const hw = Math.max(width / 2, 1)
    const hh = Math.max(height / 2, 1)
    const normDist = Math.abs(p.x - cx) / hw + Math.abs(p.y - cy) / hh
    return normDist <= 1 + threshold / Math.min(hw, hh)
  }

  // ellipse
  const rx = Math.max(width / 2, 1)
  const ry = Math.max(height / 2, 1)
  const cx = x + width / 2
  const cy = y + height / 2
  const d = Math.hypot((p.x - cx) / rx, (p.y - cy) / ry)
  return d <= 1 + threshold / Math.min(rx, ry)
}

export function isPointInElement(
  worldPoint: Point,
  el: CanvasElement,
  zoom: number
): boolean {
  const threshold = Math.max(8 / zoom, el.strokeWidth / 2 + 5 / zoom)
  const center = getElementCenter(el)
  const p = el.angle ? rotatePoint(worldPoint, center, -el.angle) : worldPoint

  const { x, y, width, height } = el

  if (el.type === 'text' || el.type === 'image') {
    return (
      p.x >= x - threshold &&
      p.x <= x + width + threshold &&
      p.y >= y - threshold &&
      p.y <= y + height + threshold
    )
  }

  if (el.type === 'rectangle') {
    const hasFill = el.backgroundColor !== 'transparent' || Boolean(el.label)
    if (hasFill) {
      return isPointInsideShape(worldPoint, el, zoom)
    }
    const tl = { x, y }
    const tr = { x: x + width, y }
    const br = { x: x + width, y: y + height }
    const bl = { x, y: y + height }
    return (
      distanceToSegment(p, tl, tr) <= threshold ||
      distanceToSegment(p, tr, br) <= threshold ||
      distanceToSegment(p, br, bl) <= threshold ||
      distanceToSegment(p, bl, tl) <= threshold
    )
  }

  if (el.type === 'diamond') {
    const cx = x + width / 2
    const cy = y + height / 2
    if (el.backgroundColor !== 'transparent' || Boolean(el.label)) {
      return isPointInsideShape(worldPoint, el, zoom)
    }
    const top = { x: cx, y }
    const right = { x: x + width, y: cy }
    const bottom = { x: cx, y: y + height }
    const left = { x, y: cy }
    return (
      distanceToSegment(p, top, right) <= threshold ||
      distanceToSegment(p, right, bottom) <= threshold ||
      distanceToSegment(p, bottom, left) <= threshold ||
      distanceToSegment(p, left, top) <= threshold
    )
  }

  if (el.type === 'ellipse') {
    const rx = Math.max(width / 2, 1)
    const ry = Math.max(height / 2, 1)
    const cx = x + width / 2
    const cy = y + height / 2
    const nx = (p.x - cx) / rx
    const ny = (p.y - cy) / ry
    const d = Math.hypot(nx, ny)
    const tol = threshold / Math.min(rx, ry)
    if (el.backgroundColor !== 'transparent' || Boolean(el.label)) {
      return isPointInsideShape(worldPoint, el, zoom)
    }
    return Math.abs(d - 1) <= Math.max(tol, 0.14)
  }

  if (el.type === 'line' || el.type === 'arrow') {
    if (el.points.length < 2) return false
    const localPts = el.points.map((pt) => ({ x: x + pt.x, y: y + pt.y }))
    if (localPts.length === 3 && el.roundness === 'round') {
      return pointOnQuadCurveDistance(p, localPts[0], localPts[1], localPts[2]) <= threshold
    }
    for (let i = 0; i < localPts.length - 1; i++) {
      if (distanceToSegment(p, localPts[i], localPts[i + 1]) <= threshold) {
        return true
      }
    }
    return false
  }

  if (el.type === 'freedraw') {
    if (el.points.length === 1) {
      return distance(p, { x: x + el.points[0].x, y: y + el.points[0].y }) <= threshold
    }
    for (let i = 0; i < el.points.length - 1; i++) {
      const a = { x: x + el.points[i].x, y: y + el.points[i].y }
      const b = { x: x + el.points[i + 1].x, y: y + el.points[i + 1].y }
      if (distanceToSegment(p, a, b) <= threshold) return true
    }
    return false
  }

  return false
}

export function boundsIntersect(a: Bounds, b: Bounds): boolean {
  return !(
    a.x + a.width < b.x ||
    b.x + b.width < a.x ||
    a.y + a.height < b.y ||
    b.y + b.height < a.y
  )
}

export function elementIntersectsBounds(el: CanvasElement, rect: Bounds): boolean {
  const aabb = getElementAABB(el)
  return boundsIntersect(aabb, rect)
}

export interface HandlePosition {
  type: HandleType
  x: number
  y: number
  cursor: string
}

export function getSelectionHandles(
  elements: CanvasElement[],
  zoom: number
): HandlePosition[] {
  if (elements.length === 0) return []

  // Single linear element gets endpoint + midpoint drag handles
  if (elements.length === 1 && (elements[0].type === 'line' || elements[0].type === 'arrow')) {
    const el = elements[0]
    const pts = getLinearWorldPoints(el)
    if (pts.length >= 2) {
      const handles: HandlePosition[] = [
        { type: 'start', x: pts[0].x, y: pts[0].y, cursor: 'grab' },
        { type: 'end', x: pts[pts.length - 1].x, y: pts[pts.length - 1].y, cursor: 'grab' },
      ]
      if (pts.length === 2) {
        handles.push({
          type: 'mid',
          x: (pts[0].x + pts[1].x) / 2,
          y: (pts[0].y + pts[1].y) / 2,
          cursor: 'grab',
        })
      } else if (pts.length === 3) {
        handles.push({
          type: 'mid',
          x: pts[1].x,
          y: pts[1].y,
          cursor: 'grab',
        })
      }
      return handles
    }
  }

  const bounds = getCommonBounds(elements)
  if (!bounds) return []

  const pad = 6 / zoom
  const angle = elements.length === 1 ? elements[0].angle : 0
  const center = {
    x: bounds.x + bounds.width / 2,
    y: bounds.y + bounds.height / 2,
  }

  const bx = bounds.x - pad
  const by = bounds.y - pad
  const bw = bounds.width + pad * 2
  const bh = bounds.height + pad * 2

  const raw: HandlePosition[] = [
    { type: 'nw', x: bx, y: by, cursor: 'nwse-resize' },
    { type: 'n', x: bx + bw / 2, y: by, cursor: 'ns-resize' },
    { type: 'ne', x: bx + bw, y: by, cursor: 'nesw-resize' },
    { type: 'e', x: bx + bw, y: by + bh / 2, cursor: 'ew-resize' },
    { type: 'se', x: bx + bw, y: by + bh, cursor: 'nwse-resize' },
    { type: 's', x: bx + bw / 2, y: by + bh, cursor: 'ns-resize' },
    { type: 'sw', x: bx, y: by + bh, cursor: 'nesw-resize' },
    { type: 'w', x: bx, y: by + bh / 2, cursor: 'ew-resize' },
    { type: 'rotate', x: bx + bw / 2, y: by - 26 / zoom, cursor: 'grab' },
  ]

  if (angle === 0) return raw
  return raw.map((h) => {
    const rp = rotatePoint({ x: h.x, y: h.y }, center, angle)
    return { ...h, x: rp.x, y: rp.y }
  })
}

export function hitTestHandle(
  worldPoint: Point,
  elements: CanvasElement[],
  zoom: number
): HandleType | null {
  const handles = getSelectionHandles(elements, zoom)
  const hitRadius = 9 / zoom
  for (const h of handles) {
    if (distance(worldPoint, { x: h.x, y: h.y }) <= hitRadius) {
      return h.type
    }
  }
  return null
}

let measureCanvas: HTMLCanvasElement | null = null

export function measureTextDimensions(
  text: string,
  fontSize: number,
  fontFamily: FontFamily,
  lineHeight = 1.25
): { width: number; height: number } {
  if (!measureCanvas && typeof document !== 'undefined') {
    measureCanvas = document.createElement('canvas')
  }
  const lines = (text || '').split('\n')
  const ctx = measureCanvas?.getContext('2d')
  let maxWidth = 0
  if (ctx) {
    ctx.font = `${fontSize}px ${FONT_FAMILY_MAP[fontFamily]}`
    for (const line of lines) {
      const m = ctx.measureText(line || ' ')
      if (m.width > maxWidth) maxWidth = m.width
    }
  } else {
    for (const line of lines) {
      maxWidth = Math.max(maxWidth, (line.length || 1) * fontSize * 0.6)
    }
  }
  return {
    width: Math.max(Math.ceil(maxWidth + 8), 24),
    height: Math.max(Math.ceil(lines.length * fontSize * lineHeight + 4), fontSize * lineHeight),
  }
}

export function updateTextMetrics(el: TextElement): TextElement {
  const { width, height } = measureTextDimensions(
    el.text || ' ',
    el.fontSize,
    el.fontFamily,
    el.lineHeight
  )
  return { ...el, width, height }
}

/** Returns the safe inner writable rectangle (local to element top-left) for a shape label. */
export function getShapeLabelInnerRect(el: CanvasElement): Bounds {
  if (el.type === 'diamond') {
    const w = Math.max(24, el.width * 0.56)
    const h = Math.max(24, el.height * 0.56)
    return { x: (el.width - w) / 2, y: (el.height - h) / 2, width: w, height: h }
  }
  if (el.type === 'ellipse') {
    const w = Math.max(24, el.width * 0.72)
    const h = Math.max(24, el.height * 0.72)
    return { x: (el.width - w) / 2, y: (el.height - h) / 2, width: w, height: h }
  }
  const padX = Math.min(12, el.width * 0.12)
  const padY = Math.min(10, el.height * 0.12)
  return {
    x: padX,
    y: padY,
    width: Math.max(20, el.width - padX * 2),
    height: Math.max(20, el.height - padY * 2),
  }
}

/** Wraps multi-line text to fit inside `maxWidth` pixels using canvas font metrics. */
export function wrapTextLines(
  text: string,
  maxWidth: number,
  fontSize: number,
  fontFamily: FontFamily
): string[] {
  if (!measureCanvas && typeof document !== 'undefined') {
    measureCanvas = document.createElement('canvas')
  }
  const ctx = measureCanvas?.getContext('2d')
  if (ctx) {
    ctx.font = `${fontSize}px ${FONT_FAMILY_MAP[fontFamily]}`
  }
  const measure = (s: string) =>
    ctx ? ctx.measureText(s).width : s.length * fontSize * 0.58

  const result: string[] = []
  const paragraphs = (text || '').split('\n')
  const safeMax = Math.max(20, maxWidth)

  for (const para of paragraphs) {
    if (!para) {
      result.push('')
      continue
    }
    const words = para.split(/(\s+)/)
    let line = ''
    for (const token of words) {
      const candidate = line + token
      if (measure(candidate) <= safeMax || !line) {
        line = candidate
      } else {
        result.push(line.trimEnd())
        line = token.trimStart()
      }
    }
    if (line || para === '') {
      result.push(line)
    }
  }
  return result.length ? result : ['']
}

export function snapValue(val: number, gridSize: number, enabled: boolean): number {
  if (!enabled || gridSize <= 0) return val
  return Math.round(val / gridSize) * gridSize
}

export function screenToWorld(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  scrollX: number,
  scrollY: number,
  zoom: number
): Point {
  return {
    x: (clientX - rect.left - scrollX) / zoom,
    y: (clientY - rect.top - scrollY) / zoom,
  }
}

export function worldToScreen(
  worldX: number,
  worldY: number,
  scrollX: number,
  scrollY: number,
  zoom: number
): Point {
  return {
    x: worldX * zoom + scrollX,
    y: worldY * zoom + scrollY,
  }
}

export function deepCloneElement<T extends CanvasElement>(el: T): T {
  return JSON.parse(JSON.stringify(el)) as T
}

export function cloneElements(elements: CanvasElement[]): CanvasElement[] {
  return JSON.parse(JSON.stringify(elements)) as CanvasElement[]
}

/** Ensures dragging/resizing a shape from any corner gives clean positive dimensions. */
export function getResizeCursor(handle: HandleType, angle: number): string {
  if (handle === 'rotate' || handle === 'start' || handle === 'end' || handle === 'mid') {
    return 'grab'
  }
  const baseAngles: Record<string, number> = {
    e: 0,
    se: 45,
    s: 90,
    sw: 135,
    w: 180,
    nw: 225,
    n: 270,
    ne: 315,
  }
  const deg = (baseAngles[handle] + (angle * 180) / Math.PI + 360) % 360
  const norm = Math.round(deg / 45) % 8
  const cursors = [
    'ew-resize',
    'nwse-resize',
    'ns-resize',
    'nesw-resize',
    'ew-resize',
    'nwse-resize',
    'ns-resize',
    'nesw-resize',
  ]
  return cursors[norm]
}
