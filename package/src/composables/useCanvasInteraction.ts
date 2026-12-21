import { ref } from 'vue'
import type {
  Bounds,
  CanvasElement,
  FreedrawElement,
  HandleType,
  HistorySnapshot,
  LinearElement,
  Point,
  ShapeElement,
  TextElement,
} from '../types/canvas'
import {
  cloneElements,
  elementIntersectsBounds,
  getCommonBounds,
  getElementCenter,
  getResizeCursor,
  hitTestHandle,
  isPointInElement,
  isPointInsideShape,
  normalizeBounds,
  normalizePointsElement,
  rotatePoint,
  screenToWorld,
  snapValue,
  updateTextMetrics,
} from '../utils/geometry'
import { createId, createSeed } from '../utils/id'
import {
  cleanDanglingBindings,
  createBinding,
  findBindTarget,
  getElementAnchorPoint,
  recomputeBoundLinearElement,
  updateBoundArrows,
} from '../utils/binding'
import { useCanvasStore } from './useCanvasStore'

type InteractionMode =
  | 'idle'
  | 'panning'
  | 'drawing'
  | 'dragging'
  | 'resizing'
  | 'rotating'
  | 'endpoint'
  | 'marquee'
  | 'erasing'

interface InteractionSession {
  mode: InteractionMode
  pointerId: number
  startClient: Point
  startWorld: Point
  lastWorld: Point
  startScroll: Point
  activeElementId: string | null
  handle: HandleType | null
  snapshot: HistorySnapshot | null
  origElements: CanvasElement[]
  origBounds: Bounds | null
  origCenter: Point | null
  origAngle: number
  didMove: boolean
  shiftAtStart: boolean
  eraseHitIds: Set<string>
  marqueeBaseIds: string[]
  startBindingTargetId: string | null
}

export function useCanvasInteraction(canvasRef: () => HTMLCanvasElement | null) {
  const store = useCanvasStore()
  const { appState, elements } = store

  const cursor = ref('default')
  const isSpacePressed = ref(false)

  let session: InteractionSession = createEmptySession()

  function createEmptySession(): InteractionSession {
    return {
      mode: 'idle',
      pointerId: -1,
      startClient: { x: 0, y: 0 },
      startWorld: { x: 0, y: 0 },
      lastWorld: { x: 0, y: 0 },
      startScroll: { x: 0, y: 0 },
      activeElementId: null,
      handle: null,
      snapshot: null,
      origElements: [],
      origBounds: null,
      origCenter: null,
      origAngle: 0,
      didMove: false,
      shiftAtStart: false,
      eraseHitIds: new Set(),
      marqueeBaseIds: [],
      startBindingTargetId: null,
    }
  }

  function updateIdleCursor(worldPoint?: Point) {
    if (appState.presentationMode || isSpacePressed.value || appState.tool === 'hand') {
      cursor.value = session.mode === 'panning' ? 'grabbing' : 'grab'
      return
    }
    if (appState.tool === 'text') {
      cursor.value = 'text'
      return
    }
    if (appState.tool === 'eraser') {
      cursor.value = 'cell'
      return
    }
    if (
      appState.tool === 'rectangle' ||
      appState.tool === 'diamond' ||
      appState.tool === 'ellipse' ||
      appState.tool === 'line' ||
      appState.tool === 'arrow' ||
      appState.tool === 'freedraw' ||
      appState.tool === 'image'
    ) {
      cursor.value = 'crosshair'
      return
    }
    // Selection tool hover
    if (worldPoint) {
      if (store.selectedElements.value.length > 0 && !appState.editingTextId) {
        const h = hitTestHandle(worldPoint, store.selectedElements.value, appState.zoom)
        if (h) {
          const angle =
            store.selectedElements.value.length === 1 ? store.selectedElements.value[0].angle : 0
          cursor.value = getResizeCursor(h, angle)
          return
        }
      }
      const hit = hitTestTopElement(worldPoint)
      cursor.value = hit ? 'move' : 'default'
      return
    }
    cursor.value = 'default'
  }

  function hitTestTopElement(worldPoint: Point): CanvasElement | null {
    for (let i = elements.value.length - 1; i >= 0; i--) {
      const el = elements.value[i]
      if (el.isDeleted) continue
      if (isPointInElement(worldPoint, el, appState.zoom)) {
        return el
      }
    }
    return null
  }

  function hitTestTopShapeInterior(worldPoint: Point): ShapeElement | null {
    let best: ShapeElement | null = null
    let bestArea = Infinity
    for (let i = elements.value.length - 1; i >= 0; i--) {
      const el = elements.value[i]
      if (el.isDeleted) continue
      if (el.type !== 'rectangle' && el.type !== 'diamond' && el.type !== 'ellipse') continue
      if (isPointInsideShape(worldPoint, el, appState.zoom)) {
        const area = el.width * el.height
        if (area < bestArea) {
          bestArea = area
          best = el
        }
      }
    }
    return best
  }

  function createTextElementAt(worldPoint: Point): TextElement {
    const el: TextElement = updateTextMetrics({
      id: createId(),
      type: 'text',
      x: snapValue(worldPoint.x, appState.gridSize, appState.snapToGrid),
      y: snapValue(worldPoint.y - appState.currentFontSize * 0.5, appState.gridSize, appState.snapToGrid),
      width: 24,
      height: appState.currentFontSize * 1.25,
      angle: 0,
      strokeColor: appState.currentStrokeColor,
      backgroundColor: 'transparent',
      fillStyle: 'solid',
      strokeWidth: 1,
      strokeStyle: 'solid',
      roughness: 0,
      roundness: 'sharp',
      opacity: appState.currentOpacity,
      seed: createSeed(),
      groupIds: [],
      isDeleted: false,
      version: 1,
      text: '',
      fontSize: appState.currentFontSize,
      fontFamily: appState.currentFontFamily,
      textAlign: appState.currentTextAlign,
      lineHeight: 1.25,
    })
    store.pushHistory()
    elements.value.push(el)
    appState.selectedIds = []
    appState.editingTextId = el.id
    store.bumpRender()
    return el
  }

  function onPointerDown(e: PointerEvent) {
    const canvas = canvasRef()
    if (!canvas) return

    // Presentation mode is strictly read-only: only panning is allowed
    if (appState.presentationMode) {
      if (e.button === 0 || e.button === 1) {
        canvas.setPointerCapture(e.pointerId)
        session = {
          ...createEmptySession(),
          mode: 'panning',
          pointerId: e.pointerId,
          startClient: { x: e.clientX, y: e.clientY },
          startScroll: { x: appState.scrollX, y: appState.scrollY },
        }
        cursor.value = 'grabbing'
      }
      return
    }

    // If currently editing text and user clicks outside, commit it first
    if (appState.editingTextId) {
      const keepTextTool = appState.tool === 'text'
      store.commitEditingText(undefined, !keepTextTool)
      if (!keepTextTool) {
        return
      }
    }

    const rect = canvas.getBoundingClientRect()
    const world = screenToWorld(e.clientX, e.clientY, rect, appState.scrollX, appState.scrollY, appState.zoom)

    // Middle mouse button, Space+drag, or Hand tool => Pan
    if (e.button === 1 || isSpacePressed.value || appState.tool === 'hand') {
      canvas.setPointerCapture(e.pointerId)
      session = {
        ...createEmptySession(),
        mode: 'panning',
        pointerId: e.pointerId,
        startClient: { x: e.clientX, y: e.clientY },
        startScroll: { x: appState.scrollX, y: appState.scrollY },
      }
      cursor.value = 'grabbing'
      return
    }

    if (e.button !== 0) return

    // Text tool => edit existing text/shape label (even inside unfilled shapes), or create standalone text element
    // preventDefault() stops the browser from stealing focus back to <canvas> after pointerdown!
    if (appState.tool === 'text') {
      e.preventDefault()
      const hit = hitTestTopElement(world)
      if (hit && hit.type === 'text') {
        store.startEditingText(hit.id)
      } else {
        const shapeHit = hitTestTopShapeInterior(world)
        if (shapeHit) {
          store.pushHistory()
          store.startEditingText(shapeHit.id)
        } else {
          createTextElementAt(world)
        }
      }
      return
    }

    // Eraser tool
    if (appState.tool === 'eraser') {
      canvas.setPointerCapture(e.pointerId)
      const hitSet = new Set<string>()
      const hit = hitTestTopElement(world)
      if (hit) hitSet.add(hit.id)
      appState.pendingErasedIds = Array.from(hitSet)
      session = {
        ...createEmptySession(),
        mode: 'erasing',
        pointerId: e.pointerId,
        startWorld: world,
        lastWorld: world,
        eraseHitIds: hitSet,
      }
      store.bumpRender()
      return
    }

    // Drawing tools
    if (
      appState.tool === 'rectangle' ||
      appState.tool === 'diamond' ||
      appState.tool === 'ellipse' ||
      appState.tool === 'line' ||
      appState.tool === 'arrow' ||
      appState.tool === 'freedraw'
    ) {
      canvas.setPointerCapture(e.pointerId)
      const sx = snapValue(world.x, appState.gridSize, appState.snapToGrid && appState.tool !== 'freedraw')
      const sy = snapValue(world.y, appState.gridSize, appState.snapToGrid && appState.tool !== 'freedraw')
      const id = createId()
      const snapshot = store.createSnapshot()

      let newEl: CanvasElement
      const base = {
        id,
        x: sx,
        y: sy,
        width: 0,
        height: 0,
        angle: 0,
        strokeColor: appState.currentStrokeColor,
        backgroundColor:
          appState.tool === 'line' || appState.tool === 'arrow' || appState.tool === 'freedraw'
            ? 'transparent'
            : appState.currentBackgroundColor,
        fillStyle: appState.currentFillStyle,
        strokeWidth: appState.currentStrokeWidth,
        strokeStyle: appState.currentStrokeStyle,
        roughness: appState.currentRoughness,
        roundness: appState.currentRoundness,
        opacity: appState.currentOpacity,
        seed: createSeed(),
        groupIds: [],
        isDeleted: false,
        version: 1,
      }

      let startBindTargetId: string | null = null
      if (appState.tool === 'rectangle' || appState.tool === 'diamond' || appState.tool === 'ellipse') {
        newEl = { ...base, type: appState.tool } as ShapeElement
      } else if (appState.tool === 'line' || appState.tool === 'arrow') {
        const startTarget = findBindTarget(world, elements.value, new Set([id]), appState.zoom)
        startBindTargetId = startTarget ? startTarget.id : null
        const isArrow = appState.tool === 'arrow'
        const startArrow = isArrow ? appState.currentStartArrowhead : 'none'
        const endArrow = isArrow ? appState.currentEndArrowhead : 'none'
        newEl = {
          ...base,
          type: appState.tool,
          points: [
            { x: 0, y: 0 },
            { x: 0, y: 0 },
          ],
          startArrowhead: startArrow,
          endArrowhead: endArrow,
          startBinding: startTarget
            ? createBinding(startTarget, isArrow, startArrow !== 'none')
            : null,
          endBinding: null,
        } as LinearElement
        appState.suggestedBindingId = startBindTargetId
      } else {
        newEl = {
          ...base,
          type: 'freedraw',
          points: [{ x: 0, y: 0 }],
          pressures: [e.pressure > 0 ? e.pressure : 0.5],
        } as FreedrawElement
      }

      elements.value.push(newEl)
      appState.selectedIds = []
      session = {
        ...createEmptySession(),
        mode: 'drawing',
        pointerId: e.pointerId,
        startClient: { x: e.clientX, y: e.clientY },
        startWorld: { x: sx, y: sy },
        lastWorld: { x: sx, y: sy },
        activeElementId: id,
        snapshot,
        startBindingTargetId: startBindTargetId,
      }
      store.bumpRender()
      return
    }

    // Selection tool
    if (appState.tool === 'selection') {
      // 1. Check resize/rotate/endpoint handles of current selection
      const sel = store.selectedElements.value
      if (sel.length > 0) {
        const handle = hitTestHandle(world, sel, appState.zoom)
        if (handle) {
          canvas.setPointerCapture(e.pointerId)
          const snapshot = store.createSnapshot()
          const origBounds = getCommonBounds(sel)
          const origCenter = origBounds
            ? { x: origBounds.x + origBounds.width / 2, y: origBounds.y + origBounds.height / 2 }
            : null
          const origAngle = sel.length === 1 ? sel[0].angle : 0

          if (handle === 'start' || handle === 'end' || handle === 'mid') {
            session = {
              ...createEmptySession(),
              mode: 'endpoint',
              pointerId: e.pointerId,
              startWorld: world,
              lastWorld: world,
              activeElementId: sel[0].id,
              handle,
              snapshot,
              origElements: cloneElements(sel),
            }
            cursor.value = 'grabbing'
            return
          }

          if (handle === 'rotate') {
            session = {
              ...createEmptySession(),
              mode: 'rotating',
              pointerId: e.pointerId,
              startWorld: world,
              lastWorld: world,
              snapshot,
              origElements: cloneElements(sel),
              origBounds,
              origCenter,
              origAngle,
            }
            cursor.value = 'grabbing'
            return
          }

          session = {
            ...createEmptySession(),
            mode: 'resizing',
            pointerId: e.pointerId,
            startWorld: world,
            lastWorld: world,
            handle,
            snapshot,
            origElements: cloneElements(sel),
            origBounds,
            origCenter,
            origAngle,
          }
          cursor.value = getResizeCursor(handle, origAngle)
          return
        }
      }

      // 2. Hit test elements
      const hit = hitTestTopElement(world)
      if (hit) {
        canvas.setPointerCapture(e.pointerId)
        if (e.shiftKey) {
          if (appState.selectedIds.includes(hit.id)) {
            appState.selectedIds = appState.selectedIds.filter((id) => id !== hit.id)
          } else {
            store.selectElements([...appState.selectedIds, hit.id], true)
          }
        } else if (!appState.selectedIds.includes(hit.id)) {
          store.selectElements([hit.id], true)
        }

        const nowSel = store.selectedElements.value
        session = {
          ...createEmptySession(),
          mode: 'dragging',
          pointerId: e.pointerId,
          startClient: { x: e.clientX, y: e.clientY },
          startWorld: world,
          lastWorld: world,
          snapshot: store.createSnapshot(),
          origElements: cloneElements(nowSel),
          shiftAtStart: e.shiftKey,
        }
        cursor.value = 'move'
        store.bumpRender()
        return
      }

      // 3. Empty canvas click => start marquee selection
      canvas.setPointerCapture(e.pointerId)
      const baseIds = e.shiftKey ? [...appState.selectedIds] : []
      if (!e.shiftKey) appState.selectedIds = []
      appState.marquee = {
        startX: world.x,
        startY: world.y,
        currentX: world.x,
        currentY: world.y,
      }
      session = {
        ...createEmptySession(),
        mode: 'marquee',
        pointerId: e.pointerId,
        startWorld: world,
        lastWorld: world,
        marqueeBaseIds: baseIds,
      }
      store.bumpRender()
    }
  }

  function onPointerMove(e: PointerEvent) {
    const canvas = canvasRef()
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const world = screenToWorld(e.clientX, e.clientY, rect, appState.scrollX, appState.scrollY, appState.zoom)

    if (session.mode === 'idle') {
      if (appState.presentationMode) {
        cursor.value = 'grab'
        return
      }
      if (appState.tool === 'arrow' || appState.tool === 'line') {
        const target = findBindTarget(world, elements.value, new Set(), appState.zoom)
        const nextId = target ? target.id : null
        if (appState.suggestedBindingId !== nextId) {
          appState.suggestedBindingId = nextId
          store.bumpRender()
        }
      } else if (appState.suggestedBindingId !== null) {
        appState.suggestedBindingId = null
        store.bumpRender()
      }
      updateIdleCursor(world)
      return
    }

    if (e.pointerId !== session.pointerId) return

    if (session.mode === 'panning') {
      appState.scrollX = session.startScroll.x + (e.clientX - session.startClient.x)
      appState.scrollY = session.startScroll.y + (e.clientY - session.startClient.y)
      store.bumpRender()
      return
    }

    if (session.mode === 'erasing') {
      const hit = hitTestTopElement(world)
      if (hit && !session.eraseHitIds.has(hit.id)) {
        session.eraseHitIds.add(hit.id)
        appState.pendingErasedIds = Array.from(session.eraseHitIds)
        store.bumpRender()
      }
      return
    }

    if (session.mode === 'marquee') {
      appState.marquee = {
        startX: session.startWorld.x,
        startY: session.startWorld.y,
        currentX: world.x,
        currentY: world.y,
      }
      const box = normalizeBounds(session.startWorld.x, session.startWorld.y, world.x, world.y)
      const hitIds = elements.value
        .filter((el) => !el.isDeleted && elementIntersectsBounds(el, box))
        .map((el) => el.id)
      store.selectElements([...session.marqueeBaseIds, ...hitIds], false)
      return
    }

    if (session.mode === 'dragging') {
      const rawDx = world.x - session.startWorld.x
      const rawDy = world.y - session.startWorld.y
      if (!session.didMove && Math.hypot(rawDx, rawDy) < 2 / appState.zoom) return
      session.didMove = true

      let dx = rawDx
      let dy = rawDy
      if (e.shiftKey) {
        if (Math.abs(dx) > Math.abs(dy)) dy = 0
        else dx = 0
      }

      const origMap = new Map(session.origElements.map((el) => [el.id, el]))
      const movedIds = new Set(origMap.keys())
      elements.value = elements.value.map((el) => {
        const orig = origMap.get(el.id)
        if (!orig) return el
        const nx = snapValue(orig.x + dx, appState.gridSize, appState.snapToGrid)
        const ny = snapValue(orig.y + dy, appState.gridSize, appState.snapToGrid)
        // If user moves an arrow itself without moving its bound target(s), detach the unmoved end(s)
        if (el.type === 'line' || el.type === 'arrow') {
          const origLinear = orig as LinearElement
          const keepStart = origLinear.startBinding && movedIds.has(origLinear.startBinding.elementId)
          const keepEnd = origLinear.endBinding && movedIds.has(origLinear.endBinding.elementId)
          return {
            ...el,
            x: nx,
            y: ny,
            startBinding: keepStart ? origLinear.startBinding : null,
            endBinding: keepEnd ? origLinear.endBinding : null,
          }
        }
        return { ...el, x: nx, y: ny }
      })
      elements.value = updateBoundArrows(elements.value, movedIds)
      store.bumpRender()
      return
    }

    if (session.mode === 'drawing' && session.activeElementId) {
      const idx = elements.value.findIndex((el) => el.id === session.activeElementId)
      if (idx === -1) return
      const el = elements.value[idx]
      session.didMove = true

      if (el.type === 'freedraw') {
        const rx = world.x - el.x
        const ry = world.y - el.y
        const last = el.points[el.points.length - 1]
        if (!last || Math.hypot(rx - last.x, ry - last.y) >= 1.5 / appState.zoom) {
          el.points.push({ x: rx, y: ry })
          el.pressures?.push(e.pressure > 0 ? e.pressure : 0.5)
          el.version = (el.version || 0) + 1
          store.bumpRender()
        }
        return
      }

      let curX = snapValue(world.x, appState.gridSize, appState.snapToGrid)
      let curY = snapValue(world.y, appState.gridSize, appState.snapToGrid)

      if (el.type === 'line' || el.type === 'arrow') {
        const isArrow = el.type === 'arrow'
        const endTarget = findBindTarget(world, elements.value, new Set([el.id]), appState.zoom)
        const startTarget = session.startBindingTargetId
          ? elements.value.find((item) => item.id === session.startBindingTargetId && !item.isDeleted) ?? null
          : null

        appState.suggestedBindingId = endTarget ? endTarget.id : null

        let startPt: Point = { x: session.startWorld.x, y: session.startWorld.y }
        let endPt: Point = { x: curX, y: curY }

        if (e.shiftKey && !endTarget) {
          let dx = curX - session.startWorld.x
          let dy = curY - session.startWorld.y
          const angle = Math.atan2(dy, dx)
          const snapped = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4)
          const len = Math.hypot(dx, dy)
          endPt = {
            x: session.startWorld.x + Math.cos(snapped) * len,
            y: session.startWorld.y + Math.sin(snapped) * len,
          }
        }

        const startBinding = startTarget
          ? createBinding(startTarget, isArrow, el.startArrowhead !== 'none')
          : null
        const endBinding = endTarget
          ? createBinding(endTarget, isArrow, el.endArrowhead !== 'none')
          : null

        if (startTarget && endTarget && startTarget.id !== endTarget.id) {
          const sc = getElementCenter(startTarget)
          const ec = getElementCenter(endTarget)
          startPt = getElementAnchorPoint(startTarget, ec, startBinding!.gap)
          endPt = getElementAnchorPoint(endTarget, sc, endBinding!.gap)
        } else if (startTarget && (!endTarget || endTarget.id !== startTarget.id)) {
          startPt = getElementAnchorPoint(startTarget, endPt, startBinding!.gap)
        } else if (endTarget && (!startTarget || endTarget.id !== startTarget.id)) {
          endPt = getElementAnchorPoint(endTarget, startPt, endBinding!.gap)
        }

        el.x = startPt.x
        el.y = startPt.y
        el.points = [
          { x: 0, y: 0 },
          { x: endPt.x - startPt.x, y: endPt.y - startPt.y },
        ]
        el.startBinding = startBinding
        el.endBinding = startTarget && endTarget && startTarget.id === endTarget.id ? null : endBinding
        if (startTarget && endTarget && startTarget.id === endTarget.id) {
          appState.suggestedBindingId = null
        }
        el.version = (el.version || 0) + 1
        store.bumpRender()
        return
      }

      // Shape elements (rectangle, diamond, ellipse)
      let sx = session.startWorld.x
      let sy = session.startWorld.y
      let dx = curX - sx
      let dy = curY - sy

      if (e.shiftKey) {
        const size = Math.max(Math.abs(dx), Math.abs(dy))
        dx = dx < 0 ? -size : size
        dy = dy < 0 ? -size : size
      }

      if (e.altKey) {
        sx -= dx
        sy -= dy
        dx *= 2
        dy *= 2
      }

      const b = normalizeBounds(sx, sy, sx + dx, sy + dy)
      el.x = b.x
      el.y = b.y
      el.width = b.width
      el.height = b.height
      el.version = (el.version || 0) + 1
      store.bumpRender()
      return
    }

    if (session.mode === 'endpoint' && session.activeElementId && session.origElements[0]) {
      const idx = elements.value.findIndex((el) => el.id === session.activeElementId)
      if (idx === -1) return
      const orig = session.origElements[0] as LinearElement
      session.didMove = true
      const isArrow = orig.type === 'arrow'
      const target = {
        x: snapValue(world.x, appState.gridSize, appState.snapToGrid),
        y: snapValue(world.y, appState.gridSize, appState.snapToGrid),
      }
      const center = getElementCenter(orig)
      const localWorld = orig.angle ? rotatePoint(target, center, -orig.angle) : target
      const relPts = orig.points.map((p) => ({ x: orig.x + p.x, y: orig.y + p.y }))

      let nextStartBinding = orig.startBinding ?? null
      let nextEndBinding = orig.endBinding ?? null

      if (session.handle === 'start') {
        const bindTarget = findBindTarget(world, elements.value, new Set([orig.id]), appState.zoom)
        const avoidSame = bindTarget && orig.endBinding?.elementId === bindTarget.id ? null : bindTarget
        appState.suggestedBindingId = avoidSame ? avoidSame.id : null
        nextStartBinding = avoidSame
          ? createBinding(avoidSame, isArrow, orig.startArrowhead !== 'none')
          : null
        relPts[0] = avoidSame
          ? getElementAnchorPoint(avoidSame, relPts[relPts.length === 3 ? 1 : relPts.length - 1], nextStartBinding!.gap)
          : localWorld
      } else if (session.handle === 'end') {
        const bindTarget = findBindTarget(world, elements.value, new Set([orig.id]), appState.zoom)
        const avoidSame = bindTarget && orig.startBinding?.elementId === bindTarget.id ? null : bindTarget
        appState.suggestedBindingId = avoidSame ? avoidSame.id : null
        nextEndBinding = avoidSame
          ? createBinding(avoidSame, isArrow, orig.endArrowhead !== 'none')
          : null
        relPts[relPts.length - 1] = avoidSame
          ? getElementAnchorPoint(avoidSame, relPts[relPts.length === 3 ? 1 : 0], nextEndBinding!.gap)
          : localWorld
      } else if (session.handle === 'mid') {
        appState.suggestedBindingId = null
        if (relPts.length === 2) {
          relPts.splice(1, 0, localWorld)
        } else if (relPts.length >= 3) {
          relPts[1] = localWorld
        }
      }

      // Build updated element & normalize
      let next: LinearElement = {
        ...orig,
        x: 0,
        y: 0,
        angle: session.handle === 'mid' ? orig.angle : 0,
        points: relPts,
        roundness: session.handle === 'mid' ? 'round' : orig.roundness,
        startBinding: nextStartBinding,
        endBinding: nextEndBinding,
        version: (elements.value[idx].version || 0) + 1,
      }
      next = normalizePointsElement(next)
      // If curved midpoint moved on a bound arrow, re-snap bound ends toward the new curve handle
      if (next.startBinding || next.endBinding) {
        const map = new Map<string, CanvasElement>()
        for (const item of elements.value) {
          if (!item.isDeleted) map.set(item.id, item)
        }
        next = recomputeBoundLinearElement(next, map)
      }
      elements.value[idx] = next
      store.bumpRender()
      return
    }

    if (session.mode === 'rotating' && session.origCenter) {
      session.didMove = true
      const startAngle = Math.atan2(
        session.startWorld.y - session.origCenter.y,
        session.startWorld.x - session.origCenter.x
      )
      const curAngle = Math.atan2(
        world.y - session.origCenter.y,
        world.x - session.origCenter.x
      )
      let delta = curAngle - startAngle

      if (session.origElements.length === 1) {
        let nextAngle = session.origAngle + delta
        if (e.shiftKey) {
          const snap = Math.PI / 12 // 15°
          nextAngle = Math.round(nextAngle / snap) * snap
        }
        const orig = session.origElements[0]
        const idx = elements.value.findIndex((el) => el.id === orig.id)
        if (idx !== -1) {
          elements.value[idx] = { ...elements.value[idx], angle: nextAngle }
          elements.value = updateBoundArrows(elements.value, new Set([orig.id]))
        }
      } else {
        if (e.shiftKey) {
          const snap = Math.PI / 12
          delta = Math.round(delta / snap) * snap
        }
        const origMap = new Map(session.origElements.map((el) => [el.id, el]))
        const rotatedIds = new Set(origMap.keys())
        elements.value = elements.value.map((el) => {
          const orig = origMap.get(el.id)
          if (!orig) return el
          const oc = getElementCenter(orig)
          const rc = rotatePoint(oc, session.origCenter!, delta)
          return {
            ...el,
            x: rc.x - orig.width / 2,
            y: rc.y - orig.height / 2,
            angle: orig.angle + delta,
          }
        })
        elements.value = updateBoundArrows(elements.value, rotatedIds)
      }
      store.bumpRender()
      return
    }

    if (session.mode === 'resizing' && session.handle && session.origBounds) {
      session.didMove = true
      const ob = session.origBounds
      const handle = session.handle

      // Single element resize (supports rotated box accurately)
      if (session.origElements.length === 1) {
        const orig = session.origElements[0]
        const center = getElementCenter(orig)
        const localStart = orig.angle ? rotatePoint(session.startWorld, center, -orig.angle) : session.startWorld
        const localCur = orig.angle ? rotatePoint(world, center, -orig.angle) : world
        const dx = localCur.x - localStart.x
        const dy = localCur.y - localStart.y

        let left = orig.x
        let top = orig.y
        let right = orig.x + orig.width
        let bottom = orig.y + orig.height

        if (handle.includes('w')) left += dx
        if (handle.includes('e')) right += dx
        if (handle.includes('n')) top += dy
        if (handle.includes('s')) bottom += dy

        if (left > right) [left, right] = [right, left]
        if (top > bottom) [top, bottom] = [bottom, top]

        let newW = Math.max(8, right - left)
        let newH = Math.max(8, bottom - top)

        const lockAspect = e.shiftKey || orig.type === 'image' || orig.type === 'text'
        if (lockAspect && orig.width > 0 && orig.height > 0 && (handle === 'nw' || handle === 'ne' || handle === 'sw' || handle === 'se')) {
          const ratio = orig.width / orig.height
          if (newW / newH > ratio) {
            newW = newH * ratio
          } else {
            newH = newW / ratio
          }
          if (handle.includes('w')) left = right - newW
          if (handle.includes('n')) top = bottom - newH
        }

        // Preserve opposite anchor point in world coords when rotated
        const newLocalCenter = { x: left + newW / 2, y: top + newH / 2 }
        const worldNewCenter = orig.angle
          ? rotatePoint(newLocalCenter, center, orig.angle)
          : newLocalCenter
        const newX = worldNewCenter.x - newW / 2
        const newY = worldNewCenter.y - newH / 2

        const idx = elements.value.findIndex((el) => el.id === orig.id)
        if (idx !== -1) {
          const scaleX = orig.width > 0 ? newW / orig.width : 1
          const scaleY = orig.height > 0 ? newH / orig.height : 1

          if (orig.type === 'freedraw' || orig.type === 'line' || orig.type === 'arrow') {
            elements.value[idx] = {
              ...orig,
              x: newX,
              y: newY,
              width: newW,
              height: newH,
              points: orig.points.map((p) => ({ x: p.x * scaleX, y: p.y * scaleY })),
              version: (elements.value[idx].version || 0) + 1,
            }
          } else if (orig.type === 'text') {
            const nextFontSize = Math.max(8, Math.round(orig.fontSize * ((scaleX + scaleY) / 2)))
            elements.value[idx] = updateTextMetrics({
              ...orig,
              x: newX,
              y: newY,
              fontSize: nextFontSize,
              version: (elements.value[idx].version || 0) + 1,
            })
          } else {
            elements.value[idx] = {
              ...orig,
              x: newX,
              y: newY,
              width: newW,
              height: newH,
              version: (elements.value[idx].version || 0) + 1,
            }
          }
          elements.value = updateBoundArrows(elements.value, new Set([orig.id]))
        }
        store.bumpRender()
        return
      }

      // Multi-element proportional resize
      let left = ob.x
      let top = ob.y
      let right = ob.x + ob.width
      let bottom = ob.y + ob.height
      const dx = world.x - session.startWorld.x
      const dy = world.y - session.startWorld.y

      if (handle.includes('w')) left += dx
      if (handle.includes('e')) right += dx
      if (handle.includes('n')) top += dy
      if (handle.includes('s')) bottom += dy

      const nb = normalizeBounds(left, top, right, bottom)
      const scaleX = ob.width > 0 ? Math.max(8, nb.width) / ob.width : 1
      const scaleY = ob.height > 0 ? Math.max(8, nb.height) / ob.height : 1

      const origMap = new Map(session.origElements.map((el) => [el.id, el]))
      elements.value = elements.value.map((el) => {
        const orig = origMap.get(el.id)
        if (!orig) return el
        const nx = nb.x + (orig.x - ob.x) * scaleX
        const ny = nb.y + (orig.y - ob.y) * scaleY
        const nw = orig.width * scaleX
        const nh = orig.height * scaleY
        if (orig.type === 'freedraw' || orig.type === 'line' || orig.type === 'arrow') {
          return {
            ...orig,
            x: nx,
            y: ny,
            width: nw,
            height: nh,
            points: orig.points.map((p) => ({ x: p.x * scaleX, y: p.y * scaleY })),
            version: (el.version || 0) + 1,
          }
        }
        if (orig.type === 'text') {
          return updateTextMetrics({
            ...orig,
            x: nx,
            y: ny,
            fontSize: Math.max(8, Math.round(orig.fontSize * Math.min(scaleX, scaleY))),
            version: (el.version || 0) + 1,
          })
        }
        return { ...orig, x: nx, y: ny, width: nw, height: nh, version: (el.version || 0) + 1 }
      })
      elements.value = updateBoundArrows(elements.value, new Set(origMap.keys()))
      store.bumpRender()
    }
  }

  function onPointerUp(_e: PointerEvent) {
    const canvas = canvasRef()
    if (canvas && session.pointerId !== -1 && canvas.hasPointerCapture(session.pointerId)) {
      canvas.releasePointerCapture(session.pointerId)
    }

    appState.suggestedBindingId = null

    if (session.mode === 'erasing') {
      if (session.eraseHitIds.size > 0) {
        store.pushHistory()
        const delSet = session.eraseHitIds
        elements.value = cleanDanglingBindings(elements.value.filter((el) => !delSet.has(el.id)))
        appState.selectedIds = appState.selectedIds.filter((id) => !delSet.has(id))
        store.scheduleSave()
      }
      appState.pendingErasedIds = []
      session = createEmptySession()
      store.bumpRender()
      updateIdleCursor()
      return
    }

    if (session.mode === 'marquee') {
      appState.marquee = null
      session = createEmptySession()
      store.bumpRender()
      updateIdleCursor()
      return
    }

    if (session.mode === 'drawing' && session.activeElementId) {
      const idx = elements.value.findIndex((el) => el.id === session.activeElementId)
      if (idx !== -1) {
        let el = elements.value[idx]
        const isTinyShape =
          (el.type === 'rectangle' || el.type === 'diamond' || el.type === 'ellipse') &&
          el.width < 4 &&
          el.height < 4
        const isTinyLine =
          (el.type === 'line' || el.type === 'arrow') &&
          Math.hypot(el.points[1].x - el.points[0].x, el.points[1].y - el.points[0].y) < 4

        if (isTinyShape || isTinyLine) {
          elements.value.splice(idx, 1)
        } else {
          if (el.type === 'freedraw' || el.type === 'line' || el.type === 'arrow') {
            el = normalizePointsElement(el)
            elements.value[idx] = { ...el, version: (el.version || 0) + 1 }
          }
          if (session.snapshot) store.pushHistory(session.snapshot)
          if (!appState.toolLocked && el.type !== 'freedraw') {
            appState.selectedIds = [el.id]
            appState.tool = 'selection'
          }
          store.scheduleSave()
        }
      }
      session = createEmptySession()
      store.bumpRender()
      updateIdleCursor()
      return
    }

    if (
      (session.mode === 'dragging' ||
        session.mode === 'resizing' ||
        session.mode === 'rotating' ||
        session.mode === 'endpoint') &&
      session.didMove
    ) {
      if (session.snapshot) store.pushHistory(session.snapshot)
      store.scheduleSave()
    }

    session = createEmptySession()
    store.bumpRender()
    updateIdleCursor()
  }

  function onDoubleClick(e: MouseEvent) {
    if (appState.presentationMode) return
    const canvas = canvasRef()
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const world = screenToWorld(e.clientX, e.clientY, rect, appState.scrollX, appState.scrollY, appState.zoom)
    const hit = hitTestTopElement(world)

    if (hit && hit.type === 'text') {
      store.startEditingText(hit.id)
      return
    }

    // Double click anywhere inside a shape (filled OR unfilled) => edit text directly inside it!
    const shapeHit = hitTestTopShapeInterior(world)
    if (shapeHit) {
      store.pushHistory()
      store.startEditingText(shapeHit.id)
      return
    }

    // Double click empty canvas => create standalone text
    if (!hit) {
      createTextElementAt(world)
    }
  }

  function onWheel(e: WheelEvent) {
    e.preventDefault()
    if (e.ctrlKey || e.metaKey) {
      const zoomFactor = Math.exp(-e.deltaY * 0.0025)
      store.zoomBy(zoomFactor, e.clientX, e.clientY)
    } else {
      appState.scrollX -= e.deltaX
      appState.scrollY -= e.deltaY
      store.bumpRender()
    }
  }

  function setSpacePressed(pressed: boolean) {
    if (isSpacePressed.value === pressed) return
    isSpacePressed.value = pressed
    updateIdleCursor()
  }

  return {
    cursor,
    isSpacePressed,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onDoubleClick,
    onWheel,
    setSpacePressed,
    updateIdleCursor,
  }
}
