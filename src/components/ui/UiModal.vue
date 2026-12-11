<script setup lang="ts">
import { onMounted, onUnmounted, watch, nextTick, ref } from "vue";
import { X } from "lucide-vue-next";
import UiButton from "./UiButton.vue";

const props = withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    subtitle?: string;
    width?: string;
    closeOnBackdrop?: boolean;
  }>(),
  {
    width: "480px",
    closeOnBackdrop: true,
  }
);

const emit = defineEmits<{
  close: [];
}>();

const panelRef = ref<HTMLElement | null>(null);

function handleKeydown(event: KeyboardEvent): void {
  if (props.open && event.key === "Escape") {
    event.preventDefault();
    emit("close");
  }
}

watch(
  () => props.open,
  async (val) => {
    if (val) {
      await nextTick();
      panelRef.value?.focus();
    }
  }
);

onMounted(() => {
  window.addEventListener("keydown", handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener("keydown", handleKeydown);
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="ui-modal-backdrop"
      @mousedown.self="closeOnBackdrop && emit('close')"
    >
      <div
        ref="panelRef"
        class="ui-modal"
        role="dialog"
        aria-modal="true"
        :aria-label="title"
        tabindex="-1"
        :style="{ maxWidth: width }"
      >
        <header class="ui-modal__head">
          <div class="ui-modal__titles">
            <h2 class="ui-modal__title">{{ title }}</h2>
            <p v-if="subtitle" class="ui-modal__subtitle">{{ subtitle }}</p>
          </div>
          <UiButton
            variant="quiet"
            size="icon"
            aria-label="Close dialog"
            @click="emit('close')"
          >
            <X :size="18" :stroke-width="1.8" />
          </UiButton>
        </header>
        <div class="ui-modal__body">
          <slot />
        </div>
        <footer v-if="$slots.footer" class="ui-modal__footer">
          <slot name="footer" />
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.ui-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgb(23 26 39 / 36%);
}

.ui-modal {
  width: 100%;
  max-height: calc(100vh - 48px);
  display: flex;
  flex-direction: column;
  border: 1px solid var(--border);
  border-radius: var(--radius-card);
  background: var(--surface);
  box-shadow: var(--shadow-popover);
  overflow: hidden;
}

.ui-modal:focus {
  outline: none;
}

.ui-modal__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 22px 24px 16px;
  border-bottom: 1px solid var(--border-subtle);
}

.ui-modal__titles {
  min-width: 0;
}

.ui-modal__title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  line-height: 1.3;
}

.ui-modal__subtitle {
  margin: 4px 0 0;
  color: var(--text-secondary);
  font-size: 13.5px;
}

.ui-modal__body {
  padding: 20px 24px;
  overflow-y: auto;
}

.ui-modal__footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  padding: 16px 24px 20px;
  border-top: 1px solid var(--border-subtle);
  background: var(--surface-soft);
}
</style>
