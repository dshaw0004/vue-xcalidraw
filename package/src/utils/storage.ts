import type { AppState, CanvasElement } from '../types/canvas'
import { createId, createSeed } from './id'

const DEFAULT_STORAGE_KEY = 'vue_xcalidraw_scene_v1'

export interface SavedSceneFile {
  type: 'vue-xcalidraw' | 'vuecalidraw'
  version: number
  appState?: Partial<Pick<AppState, 'canvasBackground' | 'showGrid' | 'theme' | 'gridSize'>>
  elements: CanvasElement[]
}

export interface StorageSaveResult {
  ok: boolean
  error?: string
}

export function saveSceneToStorage(
  elements: CanvasElement[],
  appState: AppState,
  storageKey: string | null = DEFAULT_STORAGE_KEY
): StorageSaveResult {
  if (!storageKey) {
    return { ok: false, error: 'Local storage is disabled for this editor.' }
  }
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ok: false, error: 'Local storage is not available in this browser.' }
  }
  try {
    const payload: SavedSceneFile = {
      type: 'vue-xcalidraw',
      version: 1,
      appState: {
        canvasBackground: appState.canvasBackground,
        showGrid: appState.showGrid,
        theme: appState.theme,
        gridSize: appState.gridSize,
      },
      elements: elements.filter((e) => !e.isDeleted),
    }
    window.localStorage.setItem(storageKey, JSON.stringify(payload))
    return { ok: true }
  } catch (err) {
    const isQuotaError =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' ||
        err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
        err.code === 22)
    const message = isQuotaError
      ? 'Could not save locally: browser storage quota exceeded. Try removing large images or exporting as JSON.'
      : err instanceof Error
        ? `Could not save locally: ${err.message}`
        : 'Could not save diagram to local storage.'
    console.warn('Could not persist scene to localStorage:', err)
    return { ok: false, error: message }
  }
}

export function loadSceneFromStorage(
  storageKey: string | null = DEFAULT_STORAGE_KEY
): SavedSceneFile | null {
  if (!storageKey || typeof window === 'undefined' || !window.localStorage) return null
  try {
    const raw = window.localStorage.getItem(storageKey)
    if (!raw) return null
    const parsed = JSON.parse(raw) as SavedSceneFile
    if (Array.isArray(parsed.elements)) {
      return parsed
    }
    return null
  } catch {
    return null
  }
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function downloadSceneJson(
  elements: CanvasElement[],
  appState: AppState,
  filename = 'drawing.vue-xcalidraw.json'
) {
  const payload: SavedSceneFile = {
    type: 'vue-xcalidraw',
    version: 1,
    appState: {
      canvasBackground: appState.canvasBackground,
      showGrid: appState.showGrid,
      theme: appState.theme,
      gridSize: appState.gridSize,
    },
    elements: elements.filter((e) => !e.isDeleted),
  }
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  downloadBlob(blob, filename)
}

/** Parses Vue Xcalidraw JSON, legacy VueCalidraw JSON, or basic Excalidraw JSON files. */
export function parseSceneJson(raw: string): {
  elements: CanvasElement[]
  appState?: SavedSceneFile['appState']
} {
  const data = JSON.parse(raw)
  if (!data || !Array.isArray(data.elements)) {
    throw new Error('Invalid scene file: missing elements array.')
  }

  if (data.type === 'vue-xcalidraw' || data.type === 'vuecalidraw') {
    return {
      elements: data.elements.filter((e: CanvasElement) => e && e.type && !e.isDeleted),
      appState: data.appState,
    }
  }

  // Best-effort import for standard Excalidraw JSON
  const mapped: CanvasElement[] = []
  for (const el of data.elements) {
    if (!el || el.isDeleted) continue
    const base = {
      id: el.id || createId(),
      x: Number(el.x) || 0,
      y: Number(el.y) || 0,
      width: Math.max(0, Number(el.width) || 0),
      height: Math.max(0, Number(el.height) || 0),
      angle: Number(el.angle) || 0,
      strokeColor: el.strokeColor || 'default',
      backgroundColor: el.backgroundColor || 'transparent',
      fillStyle: (el.fillStyle === 'solid' || el.fillStyle === 'cross-hatch' ? el.fillStyle : 'hachure') as CanvasElement['fillStyle'],
      strokeWidth: Number(el.strokeWidth) || 2,
      strokeStyle: (el.strokeStyle === 'dashed' || el.strokeStyle === 'dotted' ? el.strokeStyle : 'solid') as CanvasElement['strokeStyle'],
      roughness: typeof el.roughness === 'number' ? el.roughness : 1,
      roundness: (el.roundness ? 'round' : 'sharp') as CanvasElement['roundness'],
      opacity: typeof el.opacity === 'number' ? el.opacity : 100,
      seed: Number(el.seed) || createSeed(),
      groupIds: Array.isArray(el.groupIds) ? el.groupIds : [],
      isDeleted: false,
      version: 1,
    }

    if (el.type === 'rectangle' || el.type === 'diamond' || el.type === 'ellipse') {
      mapped.push({
        ...base,
        type: el.type,
        label: typeof el.label === 'string' ? el.label : undefined,
        labelFontSize: Number(el.labelFontSize) || undefined,
        labelFontFamily: el.labelFontFamily,
        labelAlign: el.labelAlign,
      })
    } else if (el.type === 'line' || el.type === 'arrow') {
      const pts = Array.isArray(el.points)
        ? el.points.map((p: [number, number] | { x: number; y: number }) =>
            Array.isArray(p) ? { x: p[0], y: p[1] } : { x: p.x, y: p.y }
          )
        : [
            { x: 0, y: 0 },
            { x: base.width, y: base.height },
          ]
      mapped.push({
        ...base,
        type: el.type,
        points: pts,
        startArrowhead: el.startArrowhead || 'none',
        endArrowhead: el.type === 'arrow' ? el.endArrowhead || 'arrow' : 'none',
        startBinding: el.startBinding?.elementId
          ? { elementId: el.startBinding.elementId, gap: Number(el.startBinding.gap) || 6 }
          : null,
        endBinding: el.endBinding?.elementId
          ? { elementId: el.endBinding.elementId, gap: Number(el.endBinding.gap) || 6 }
          : null,
      })
    } else if (el.type === 'freedraw') {
      const pts = Array.isArray(el.points)
        ? el.points.map((p: [number, number] | { x: number; y: number }) =>
            Array.isArray(p) ? { x: p[0], y: p[1] } : { x: p.x, y: p.y }
          )
        : []
      mapped.push({
        ...base,
        type: 'freedraw',
        points: pts,
      })
    } else if (el.type === 'text') {
      mapped.push({
        ...base,
        type: 'text',
        text: String(el.text || ''),
        fontSize: Number(el.fontSize) || 22,
        fontFamily: el.fontFamily === 2 ? 'sans' : el.fontFamily === 3 ? 'mono' : 'hand',
        textAlign: el.textAlign === 'center' || el.textAlign === 'right' ? el.textAlign : 'left',
        lineHeight: Number(el.lineHeight) || 1.25,
      })
    }
  }

  return {
    elements: mapped,
    appState: data.appState?.viewBackgroundColor
      ? { canvasBackground: data.appState.viewBackgroundColor }
      : undefined,
  }
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Failed to read image file.'))
    reader.readAsDataURL(file)
  })
}

export function loadImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight })
    img.onerror = () => reject(new Error('Invalid image file.'))
    img.src = dataUrl
  })
}
