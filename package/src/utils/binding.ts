import type {
  ArrowBinding,
  CanvasElement,
  LinearElement,
  Point,
} from '../types/canvas'
import {
  getElementCenter,
  getLinearWorldPoints,
  normalizePointsElement,
  rotatePoint,
} from './geometry'

export const BIND_GAP_ARROW = 6
export const BIND_GAP_LINE = 2

export function isBindableElement(el: CanvasElement): boolean {
  return (
    !el.isDeleted &&
    (el.type === 'rectangle' ||
      el.type === 'diamond' ||
      el.type === 'ellipse' ||
      el.type === 'text' ||
      el.type === 'image' ||
      el.type === 'freedraw')
  )
}

function pointDistanceToRect(p: Point, x: number, y: number, w: number, h: number): number {
  const dx = Math.max(x - p.x, 0, p.x - (x + w))
  const dy = Math.max(y - p.y, 0, p.y - (y + h))
  return Math.hypot(dx, dy)
}

function distanceToElementInteriorOrBorder(worldPoint: Point, el: CanvasElement): number {
  const center = getElementCenter(el)
  const p = el.angle ? rotatePoint(worldPoint, center, -el.angle) : worldPoint
  const { x, y, width, height } = el

  if (el.type === 'ellipse') {
    const rx = Math.max(width / 2, 1)
    const ry = Math.max(height / 2, 1)
    const dx = p.x - (x + rx)
    const dy = p.y - (y + ry)
    const norm = Math.hypot(dx / rx, dy / ry)
    if (norm <= 1) return 0
    // Approximate radial distance outside ellipse
    return (norm - 1) * Math.min(rx, ry)
  }

  if (el.type === 'diamond') {
    const hw = Math.max(width / 2, 1)
    const hh = Math.max(height / 2, 1)
    const cx = x + hw
    const cy = y + hh
    const norm = Math.abs(p.x - cx) / hw + Math.abs(p.y - cy) / hh
    if (norm <= 1) return 0
    return (norm - 1) * (Math.min(hw, hh) / Math.SQRT2)
  }

  // rectangle, text, image, freedraw
  return pointDistanceToRect(p, x, y, width, height)
}

/**
 * Finds the best element to bind an arrow endpoint to near `worldPoint`.
 * Works for shapes, text, images, and freedraw strokes.
 */
export function findBindTarget(
  worldPoint: Point,
  elements: CanvasElement[],
  excludeIds: Set<string>,
  zoom: number
): CanvasElement | null {
  const maxDist = Math.max(18 / zoom, 10)
  let bestEl: CanvasElement | null = null
  let bestScore = Infinity

  // Iterate top-most first
  for (let i = elements.length - 1; i >= 0; i--) {
    const el = elements[i]
    if (!isBindableElement(el) || excludeIds.has(el.id)) continue
    const dist = distanceToElementInteriorOrBorder(worldPoint, el)
    if (dist > maxDist) continue

    // If inside the element (dist === 0), prefer smaller area so inner text/boxes win over big containers
    const area = Math.max(1, el.width * el.height)
    const score = dist === 0 ? Math.min(0.99, area / 1e9) : 1 + dist
    if (score < bestScore) {
      bestScore = score
      bestEl = el
    }
  }

  return bestEl
}

/**
 * Intersects a ray starting at `origin` toward `center` (in local unrotated coordinates)
 * with the element's boundary, then pushes outward by `gap`.
 */
function intersectLocalBoundary(
  el: CanvasElement,
  localFrom: Point,
  gap: number
): Point {
  const cx = el.x + el.width / 2
  const cy = el.y + el.height / 2
  const hw = Math.max(el.width / 2, 1)
  const hh = Math.max(el.height / 2, 1)

  const dx = localFrom.x - cx
  const dy = localFrom.y - cy
  const len = Math.hypot(dx, dy)

  // Degenerate case: from point sits directly on center
  if (len < 0.001) {
    return { x: cx + hw + gap, y: cy }
  }

  const ux = dx / len
  const uy = dy / len
  let tBoundary = 0

  if (el.type === 'ellipse') {
    const denom = Math.hypot(ux / hw, uy / hh)
    tBoundary = denom > 0 ? 1 / denom : Math.max(hw, hh)
  } else if (el.type === 'diamond') {
    const denom = Math.abs(ux) / hw + Math.abs(uy) / hh
    tBoundary = denom > 0 ? 1 / denom : Math.max(hw, hh)
  } else {
    // Rectangle / text / image / freedraw box
    const padX = el.type === 'text' ? 4 : 0
    const padY = el.type === 'text' ? 2 : 0
    const tx = Math.abs(ux) > 1e-6 ? (hw + padX) / Math.abs(ux) : Infinity
    const ty = Math.abs(uy) > 1e-6 ? (hh + padY) / Math.abs(uy) : Infinity
    tBoundary = Math.min(tx, ty)
  }

  const dist = tBoundary + gap
  return {
    x: cx + ux * dist,
    y: cy + uy * dist,
  }
}

/**
 * Returns the world-space anchor point on `target`'s boundary facing `otherWorldPoint`,
 * offset outward by `gap`.
 */
export function getElementAnchorPoint(
  target: CanvasElement,
  otherWorldPoint: Point,
  gap: number
): Point {
  const center = getElementCenter(target)
  const localFrom = target.angle
    ? rotatePoint(otherWorldPoint, center, -target.angle)
    : otherWorldPoint
  const localHit = intersectLocalBoundary(target, localFrom, gap)
  return target.angle ? rotatePoint(localHit, center, target.angle) : localHit
}

export function createBinding(
  target: CanvasElement,
  isArrow: boolean,
  hasArrowhead: boolean
): ArrowBinding {
  return {
    elementId: target.id,
    gap: isArrow && hasArrowhead ? BIND_GAP_ARROW : BIND_GAP_LINE,
  }
}

/**
 * Recomputes a bound linear element's endpoints so they stay cleanly attached to
 * their bound target elements while respecting rotation, gaps, and optional curve midpoint.
 */
export function recomputeBoundLinearElement(
  el: LinearElement,
  elementMap: Map<string, CanvasElement>
): LinearElement {
  const startTarget = el.startBinding ? elementMap.get(el.startBinding.elementId) : undefined
  const endTarget = el.endBinding ? elementMap.get(el.endBinding.elementId) : undefined

  const validStart = startTarget && !startTarget.isDeleted ? startTarget : undefined
  const validEnd = endTarget && !endTarget.isDeleted ? endTarget : undefined

  if (!validStart && !validEnd) {
    return el
  }

  const worldPts = getLinearWorldPoints(el)
  if (worldPts.length < 2) return el

  const origStart = worldPts[0]
  const origEnd = worldPts[worldPts.length - 1]
  const isCurved = worldPts.length === 3
  const midPt = isCurved ? worldPts[1] : null

  let newStart = origStart
  let newEnd = origEnd
  let newMid = midPt

  const startGap = el.startBinding?.gap ?? (el.type === 'arrow' && el.startArrowhead !== 'none' ? BIND_GAP_ARROW : BIND_GAP_LINE)
  const endGap = el.endBinding?.gap ?? (el.type === 'arrow' && el.endArrowhead !== 'none' ? BIND_GAP_ARROW : BIND_GAP_LINE)

  if (validStart && validEnd) {
    const sc = getElementCenter(validStart)
    const ec = getElementCenter(validEnd)
    const startAim = newMid ?? ec
    const endAim = newMid ?? sc
    newStart = getElementAnchorPoint(validStart, startAim, startGap)
    newEnd = getElementAnchorPoint(validEnd, endAim, endGap)
  } else if (validStart) {
    const startAim = newMid ?? origEnd
    newStart = getElementAnchorPoint(validStart, startAim, startGap)
  } else if (validEnd) {
    const endAim = newMid ?? origStart
    newEnd = getElementAnchorPoint(validEnd, endAim, endGap)
  }

  const nextWorldPts: Point[] = isCurved && newMid
    ? [newStart, newMid, newEnd]
    : [newStart, newEnd]

  const updated: LinearElement = {
    ...el,
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    angle: 0,
    points: nextWorldPts,
    startBinding: validStart ? el.startBinding : null,
    endBinding: validEnd ? el.endBinding : null,
    version: (el.version || 0) + 1,
  }

  return normalizePointsElement(updated)
}

/**
 * Updates every arrow/line bound to any element in `changedIds`.
 * Returns a new elements array only if at least one arrow changed.
 */
export function updateBoundArrows(
  elements: CanvasElement[],
  changedIds: Set<string>
): CanvasElement[] {
  if (changedIds.size === 0) return elements
  const map = new Map<string, CanvasElement>()
  for (const el of elements) {
    if (!el.isDeleted) map.set(el.id, el)
  }

  let modified = false
  const next = elements.map((el) => {
    if (el.isDeleted || (el.type !== 'arrow' && el.type !== 'line')) return el
    const sHit = el.startBinding && changedIds.has(el.startBinding.elementId)
    const eHit = el.endBinding && changedIds.has(el.endBinding.elementId)
    if (!sHit && !eHit) return el
    // Don't recompute an arrow that is itself being moved together with both targets?
    // Actually recomputing from the moved targets' new world positions keeps it perfectly snapped!
    modified = true
    return recomputeBoundLinearElement(el, map)
  })

  return modified ? next : elements
}

/**
 * Clears any startBinding/endBinding referencing deleted or missing element IDs.
 */
export function cleanDanglingBindings(elements: CanvasElement[]): CanvasElement[] {
  const existing = new Set<string>()
  for (const el of elements) {
    if (!el.isDeleted) existing.add(el.id)
  }
  return elements.map((el) => {
    if (el.type !== 'arrow' && el.type !== 'line') return el
    const badStart = el.startBinding && !existing.has(el.startBinding.elementId)
    const badEnd = el.endBinding && !existing.has(el.endBinding.elementId)
    if (!badStart && !badEnd) return el
    return {
      ...el,
      startBinding: badStart ? null : el.startBinding,
      endBinding: badEnd ? null : el.endBinding,
    }
  })
}
