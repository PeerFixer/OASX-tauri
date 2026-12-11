<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, useId } from "vue";
import { Check, ChevronDown } from "lucide-vue-next";

export interface UiSelectOption {
  value: string;
  label: string;
  subtitle?: string;
  badge?: string;
  disabled?: boolean;
}

const props = withDefaults(
  defineProps<{
    modelValue: string;
    options: UiSelectOption[];
    label?: string;
    placeholder?: string;
    disabled?: boolean;
    compact?: boolean;
    rich?: boolean;
    id?: string;
  }>(),
  {
    placeholder: "Select...",
    disabled: false,
    compact: false,
    rich: false,
  }
);

const emit = defineEmits<{
  "update:modelValue": [value: string];
}>();

const generatedId = useId();
const triggerId = computed(() => props.id || `ui-select-${generatedId}`);
const listboxId = computed(() => `${triggerId.value}-listbox`);

const rootRef = ref<HTMLElement | null>(null);
const triggerRef = ref<HTMLButtonElement | null>(null);
const isOpen = ref(false);
const activeIndex = ref(-1);

const selectedOption = computed(() =>
  props.options.find((item) => item.value === props.modelValue)
);

function openMenu(): void {
  if (props.disabled) return;
  isOpen.value = true;
  const idx = props.options.findIndex((o) => o.value === props.modelValue);
  activeIndex.value = idx >= 0 ? idx : 0;
}

function closeMenu(restoreFocus = false): void {
  if (!isOpen.value) return;
  isOpen.value = false;
  activeIndex.value = -1;
  if (restoreFocus) {
    void nextTick(() => triggerRef.value?.focus());
  }
}

function toggleMenu(): void {
  if (isOpen.value) {
    closeMenu(false);
  } else {
    openMenu();
  }
}

function selectOption(option: UiSelectOption): void {
  if (option.disabled) return;
  emit("update:modelValue", option.value);
  closeMenu(true);
}

function moveActive(delta: number): void {
  const len = props.options.length;
  if (len === 0) return;
  let next = activeIndex.value;
  for (let i = 0; i < len; i++) {
    next = (next + delta + len) % len;
    if (!props.options[next]?.disabled) {
      activeIndex.value = next;
      return;
    }
  }
}

function handleKeydown(event: KeyboardEvent): void {
  if (props.disabled) return;
  if (event.key === "Escape") {
    if (isOpen.value) {
      event.preventDefault();
      closeMenu(true);
    }
    return;
  }
  if (event.key === "ArrowDown") {
    event.preventDefault();
    if (!isOpen.value) {
      openMenu();
    } else {
      moveActive(1);
    }
    return;
  }
  if (event.key === "ArrowUp") {
    event.preventDefault();
    if (!isOpen.value) {
      openMenu();
    } else {
      moveActive(-1);
    }
    return;
  }
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    if (!isOpen.value) {
      openMenu();
    } else if (activeIndex.value >= 0 && props.options[activeIndex.value]) {
      selectOption(props.options[activeIndex.value]);
    }
  }
}

function handleClickOutside(event: MouseEvent): void {
  if (!isOpen.value) return;
  const target = event.target as Node | null;
  if (rootRef.value && target && !rootRef.value.contains(target)) {
    closeMenu(false);
  }
}

onMounted(() => {
  document.addEventListener("mousedown", handleClickOutside);
});

onUnmounted(() => {
  document.removeEventListener("mousedown", handleClickOutside);
});
</script>

<template>
  <div ref="rootRef" class="ui-select-wrap" @keydown="handleKeydown">
    <label v-if="label" class="ui-select-label" :for="triggerId">
      {{ label }}
    </label>
    <button
      :id="triggerId"
      ref="triggerRef"
      class="ui-select"
      :class="{
        'ui-select--compact': compact,
        'ui-select--rich': rich,
        'ui-select--open': isOpen,
      }"
      type="button"
      :disabled="disabled"
      aria-haspopup="listbox"
      :aria-expanded="isOpen"
      :aria-controls="listboxId"
      @click="toggleMenu"
    >
      <slot name="prefix" :selected="selectedOption" />
      <span class="ui-select__copy">
        <strong class="ui-select__label-text">
          {{ selectedOption?.label ?? (modelValue || placeholder) }}
        </strong>
        <small v-if="rich && selectedOption?.subtitle" class="ui-select__sub">
          {{ selectedOption.subtitle }}
        </small>
      </span>
      <ChevronDown
        class="ui-select__chevron"
        :class="{ 'ui-select__chevron--open': isOpen }"
        :size="18"
        :stroke-width="1.8"
        aria-hidden="true"
      />
    </button>

    <div
      v-if="isOpen"
      :id="listboxId"
      class="ui-select__popover"
      role="listbox"
      :aria-labelledby="triggerId"
    >
      <div
        v-for="(option, idx) in options"
        :key="option.value"
        class="ui-select__option"
        :class="{
          'ui-select__option--selected': option.value === modelValue,
          'ui-select__option--active': idx === activeIndex,
          'ui-select__option--disabled': option.disabled,
        }"
        role="option"
        :aria-selected="option.value === modelValue"
        @mouseenter="activeIndex = idx"
        @click="selectOption(option)"
      >
        <div class="ui-select__option-copy">
          <span class="ui-select__option-title">{{ option.label }}</span>
          <small v-if="option.subtitle" class="ui-select__option-sub">
            {{ option.subtitle }}
          </small>
        </div>
        <span v-if="option.badge" class="ui-select__option-badge">
          {{ option.badge }}
        </span>
        <Check
          v-if="option.value === modelValue"
          class="ui-select__check"
          :size="16"
          :stroke-width="2"
          aria-hidden="true"
        />
      </div>
      <div v-if="$slots.footer" class="ui-select__footer">
        <slot name="footer" :close="() => closeMenu(false)" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.ui-select-wrap {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.ui-select-label {
  display: block;
  margin-bottom: 7px;
  color: var(--text-secondary);
  font-size: 14px;
  font-weight: 600;
}

.ui-select {
  display: flex;
  width: 100%;
  min-height: 54px;
  align-items: center;
  gap: 11px;
  padding: 8px 14px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-control);
  color: var(--text);
  background: var(--surface);
  text-align: left;
  cursor: pointer;
  transition:
    border-color var(--transition-fast),
    box-shadow var(--transition-fast);
}

.ui-select--compact {
  min-height: 46px;
  padding: 6px 12px;
}

.ui-select--rich {
  min-height: 58px;
}

.ui-select:hover:not(:disabled) {
  border-color: var(--border-hover);
}

.ui-select--open,
.ui-select:focus-visible {
  border-color: var(--border-focus);
  box-shadow: var(--focus-ring);
}

.ui-select:disabled {
  background: var(--surface-soft);
  border-color: var(--border);
  opacity: 0.65;
  cursor: not-allowed;
}

.ui-select__copy {
  min-width: 0;
  flex: 1;
}

.ui-select__label-text {
  display: block;
  font-size: 15px;
  font-weight: 600;
  line-height: 1.35;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ui-select__sub {
  display: block;
  margin-top: 2px;
  color: var(--text-secondary);
  font-size: var(--text-sm);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ui-select__chevron {
  flex: 0 0 auto;
  color: var(--info);
  transition: transform var(--transition-fast);
}

.ui-select__chevron--open {
  transform: rotate(180deg);
}

.ui-select__popover {
  position: absolute;
  z-index: 60;
  top: calc(100% + 6px);
  left: 0;
  right: 0;
  max-height: 290px;
  overflow-y: auto;
  padding: 6px;
  border: 1px solid var(--border);
  border-radius: var(--radius-control);
  background: var(--surface);
  box-shadow: var(--shadow-popover);
}

.ui-select__option {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 40px;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: background var(--transition-fast);
}

.ui-select__option--active {
  background: var(--rail-hover);
}

.ui-select__option--selected {
  background: var(--surface-active);
}

.ui-select__option--disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.ui-select__option-copy {
  min-width: 0;
  flex: 1;
}

.ui-select__option-title {
  display: block;
  font-size: 14px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ui-select__option--selected .ui-select__option-title {
  font-weight: 600;
}

.ui-select__option-sub {
  display: block;
  color: var(--text-secondary);
  font-size: var(--text-xs);
}

.ui-select__option-badge {
  flex: 0 0 auto;
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background: var(--surface-control);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 500;
}

.ui-select__check {
  flex: 0 0 auto;
  color: var(--accent);
}

.ui-select__footer {
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px solid var(--border-subtle);
}
</style>
