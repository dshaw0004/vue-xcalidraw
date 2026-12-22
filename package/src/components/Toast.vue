<script setup lang="ts">
import { useCanvasStore } from '../composables/useCanvasStore'

const store = useCanvasStore()
</script>

<template>
  <div class="toast-stack" aria-live="polite">
    <TransitionGroup name="toast">
      <div
        v-for="t in store.toasts.value"
        :key="t.id"
        class="toast-item island"
        :class="t.kind || 'info'"
        :role="t.kind === 'error' ? 'alert' : 'status'"
      >
        {{ t.message }}
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.toast-stack {
  position: absolute;
  bottom: 62px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 90;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  pointer-events: none;
}

.toast-item {
  padding: 8px 14px;
  font-size: 12.5px;
  font-weight: 500;
  border-radius: 999px;
  color: var(--text-primary);
}

.toast-item.success {
  color: #2b8a3e;
}

[data-theme='dark'] .toast-item.success {
  color: #8ce99a;
}

.toast-item.error {
  color: var(--color-danger);
  background: var(--color-danger-soft);
  border: 1px solid rgba(224, 49, 49, 0.28);
}

.toast-enter-active,
.toast-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(8px);
}
</style>
