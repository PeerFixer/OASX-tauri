<script setup lang="ts">
import { computed, useId } from "vue";

const props = withDefaults(
  defineProps<{
    modelValue: string;
    label?: string;
    hint?: string;
    error?: string;
    placeholder?: string;
    type?: "text" | "password" | "textarea" | "number";
    rows?: number;
    disabled?: boolean;
    readonly?: boolean;
    compact?: boolean;
    autocomplete?: string;
    inputMode?: "text" | "decimal" | "numeric";
    id?: string;
  }>(),
  {
    type: "text",
    rows: 3,
    disabled: false,
    readonly: false,
    compact: false,
  }
);

const emit = defineEmits<{
  "update:modelValue": [value: string];
  blur: [event: FocusEvent];
  enter: [event: KeyboardEvent];
}>();

const generatedId = useId();
const controlId = computed(() => props.id || `ui-ctrl-${generatedId}`);

function onInput(event: Event): void {
  const target = event.target as HTMLInputElement | HTMLTextAreaElement;
  emit("update:modelValue", target.value);
}
</script>

<template>
  <div class="ui-field">
    <label v-if="label" class="ui-field-label" :for="controlId">
      {{ label }}
    </label>
    <div
      class="ui-control"
      :class="{
        'ui-control--compact': compact,
        'ui-control--textarea': type === 'textarea',
        'ui-control--error': Boolean(error),
        'ui-control--disabled': disabled,
      }"
    >
      <span v-if="$slots.prefix" class="ui-control__slot ui-control__prefix">
        <slot name="prefix" />
      </span>

      <textarea
        v-if="type === 'textarea'"
        :id="controlId"
        class="ui-control__input ui-control__textarea"
        :value="modelValue"
        :rows="rows"
        :placeholder="placeholder"
        :disabled="disabled"
        :readonly="readonly"
        :aria-invalid="Boolean(error) || undefined"
        @input="onInput"
        @blur="emit('blur', $event)"
      />
      <input
        v-else
        :id="controlId"
        class="ui-control__input"
        :type="type"
        :value="modelValue"
        :placeholder="placeholder"
        :disabled="disabled"
        :readonly="readonly"
        :autocomplete="autocomplete"
        :inputmode="inputMode"
        :aria-invalid="Boolean(error) || undefined"
        @input="onInput"
        @blur="emit('blur', $event)"
        @keydown.enter="emit('enter', $event)"
      />

      <span v-if="$slots.suffix" class="ui-control__slot ui-control__suffix">
        <slot name="suffix" />
      </span>
    </div>
    <p v-if="error" class="ui-field-error" role="alert">{{ error }}</p>
    <p v-else-if="hint" class="ui-field-hint">{{ hint }}</p>
  </div>
</template>

<style scoped>
.ui-field {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.ui-field-label {
  display: block;
  margin-bottom: 7px;
  color: var(--text-secondary);
  font-size: 14px;
  font-weight: 600;
  line-height: 1.4;
}

.ui-control {
  display: flex;
  min-height: 54px;
  align-items: center;
  gap: 10px;
  padding: 8px 14px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-control);
  color: var(--text);
  background: var(--surface);
  transition:
    border-color var(--transition-fast),
    box-shadow var(--transition-fast),
    background var(--transition-fast);
}

.ui-control--compact {
  min-height: 46px;
  padding: 6px 12px;
}

.ui-control--textarea {
  min-height: 92px;
  align-items: flex-start;
  padding-block: 10px;
}

.ui-control:hover:not(.ui-control--disabled) {
  border-color: var(--border-hover);
}

.ui-control:focus-within:not(.ui-control--disabled) {
  border-color: var(--border-focus);
  box-shadow: var(--focus-ring);
}

.ui-control--error {
  border-color: var(--danger);
  background: var(--surface);
}

.ui-control--error:focus-within {
  border-color: var(--danger);
  box-shadow: 0 0 0 3px rgb(196 91 85 / 16%);
}

.ui-control--disabled {
  background: var(--surface-soft);
  border-color: var(--border);
  color: var(--text-secondary);
  cursor: not-allowed;
}

.ui-control__input {
  width: 100%;
  min-width: 0;
  border: 0;
  outline: 0;
  padding: 0;
  background: transparent;
  color: inherit;
  font-size: 15px;
  line-height: 1.5;
}

.ui-control__input:focus-visible {
  box-shadow: none;
}

.ui-control__input::placeholder {
  color: var(--text-tertiary);
}

.ui-control__textarea {
  resize: vertical;
  min-height: 68px;
}

.ui-control__slot {
  display: inline-flex;
  align-items: center;
  flex: 0 0 auto;
  color: var(--text-secondary);
}

.ui-control__prefix {
  color: var(--info);
}

.ui-field-hint {
  margin: 6px 0 0;
  color: var(--text-secondary);
  font-size: var(--text-xs);
  line-height: 1.55;
}

.ui-field-error {
  margin: 6px 0 0;
  color: var(--danger);
  font-size: var(--text-xs);
  font-weight: 500;
  line-height: 1.5;
}
</style>
