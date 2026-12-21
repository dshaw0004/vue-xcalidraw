export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `el_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
}

export function createSeed(): number {
  return Math.floor(Math.random() * 2147483647) || 1
}
