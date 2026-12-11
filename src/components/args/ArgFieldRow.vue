<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from "vue";
import UiControl from "@/components/ui/UiControl.vue";
import UiSelect, { type UiSelectOption } from "@/components/ui/UiSelect.vue";
import UiSwitch from "@/components/ui/UiSwitch.vue";
import DateTimeInput from "./DateTimeInput.vue";
import TimeDeltaInput from "./TimeDeltaInput.vue";
import TimeInput from "./TimeInput.vue";
import type { ArgumentItem } from "@/types/args";
import { t } from "@/i18n";

const props = defineProps<{
  groupName: string;
  item: ArgumentItem;
  saving?: boolean;
}>();

const emit = defineEmits<{
  submit: [submitType: string, value: string | number | boolean];
}>();

const textDraft = ref(String(props.item.value ?? ""));
const justSaved = ref(false);
let pendingSubmit: { submitType: string; value: string } | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let savedBadgeTimer: ReturnType<typeof setTimeout> | null = null;

watch(
  () => props.item.value,
  (val) => {
    textDraft.value = String(val ?? "");
  }
);

const translatedTitle = computed(() => t(props.item.name));
const translatedDesc = computed(() =>
  props.item.description ? t(props.item.description) : ""
);

const enumOptions = computed<UiSelectOption[]>(() =>
  (props.item.enumEnum ?? []).map((opt) => ({
    value: opt,
    label: t(opt),
  }))
);

function markSaved(): void {
  justSaved.value = true;
  if (savedBadgeTimer) clearTimeout(savedBadgeTimer);
  savedBadgeTimer = setTimeout(() => {
    justSaved.value = false;
  }, 1500);
}

function submitImmediate(
  submitType: string,
  val: string | number | boolean
): void {
  emit("submit", submitType, val);
  markSaved();
}

function flushPendingSubmit(): void {
  if (!pendingSubmit) return;
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  const { submitType, value } = pendingSubmit;
  pendingSubmit = null;
  emit("submit", submitType, value);
  markSaved();
}

function scheduleDebouncedSubmit(submitType: string, raw: string): void {
  let cleaned = raw;
  if (submitType === "number") {
    cleaned = raw.replace(/[^0-9.-]/g, "");
  } else if (submitType === "integer") {
    cleaned = raw.replace(/[^0-9-]/g, "");
  }
  textDraft.value = cleaned;
  pendingSubmit = { submitType, value: cleaned };

  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    flushPendingSubmit();
  }, 1000);
}

onUnmounted(() => {
  if (debounceTimer) clearTimeout(debounceTimer);
  if (savedBadgeTimer) clearTimeout(savedBadgeTimer);
});
</script>

<template>
  <div
    class="arg-row"
    :class="{
      'arg-row--switch': item.type === 'boolean',
      'arg-row--block': item.type === 'multi_line',
    }"
  >
    <div class="arg-row__info">
      <div class="arg-row__title-line">
        <span class="arg-row__title">{{ translatedTitle }}</span>
        <span v-if="saving" class="arg-row__status">{{ t("Saving...") }}</span>
        <span
          v-else-if="justSaved"
          class="arg-row__status arg-row__status--saved"
        >
          {{ t("Saved") }}
        </span>
      </div>
      <p v-if="translatedDesc" class="arg-row__desc">{{ translatedDesc }}</p>
    </div>

    <div class="arg-row__control">
      <UiSwitch
        v-if="item.type === 'boolean'"
        :model-value="Boolean(item.value)"
        :aria-label="translatedTitle"
        :on-label="t('Enabled')"
        :off-label="t('Disabled')"
        @update:model-value="submitImmediate('boolean', $event)"
      />

      <UiControl
        v-else-if="item.type === 'string'"
        :model-value="textDraft"
        compact
        @update:model-value="scheduleDebouncedSubmit('string', $event)"
        @blur="flushPendingSubmit"
        @enter="flushPendingSubmit"
      />

      <UiControl
        v-else-if="item.type === 'multi_line'"
        :model-value="textDraft"
        type="textarea"
        :rows="3"
        @update:model-value="scheduleDebouncedSubmit('string', $event)"
        @blur="flushPendingSubmit"
      />

      <UiControl
        v-else-if="item.type === 'number'"
        :model-value="textDraft"
        compact
        input-mode="decimal"
        @update:model-value="scheduleDebouncedSubmit('number', $event)"
        @blur="flushPendingSubmit"
        @enter="flushPendingSubmit"
      />

      <UiControl
        v-else-if="item.type === 'integer'"
        :model-value="textDraft"
        compact
        input-mode="numeric"
        @update:model-value="scheduleDebouncedSubmit('integer', $event)"
        @blur="flushPendingSubmit"
        @enter="flushPendingSubmit"
      />

      <UiSelect
        v-else-if="item.type === 'enum'"
        :model-value="String(item.value ?? '')"
        :options="enumOptions"
        compact
        @update:model-value="submitImmediate('enum', $event)"
      />

      <DateTimeInput
        v-else-if="item.type === 'date_time'"
        :model-value="item.value"
        :aria-label="translatedTitle"
        @change="submitImmediate('date_time', $event)"
      />

      <TimeDeltaInput
        v-else-if="item.type === 'time_delta'"
        :model-value="item.value"
        :aria-label="translatedTitle"
        @change="submitImmediate('time_delta', $event)"
      />

      <TimeInput
        v-else-if="item.type === 'time'"
        :model-value="item.value"
        :aria-label="translatedTitle"
        @change="submitImmediate('time', $event)"
      />

      <UiControl
        v-else
        :model-value="String(item.value ?? '')"
        compact
        readonly
      />
    </div>
  </div>
</template>

<style scoped>
.arg-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(200px, 240px);
  align-items: center;
  gap: 16px;
  padding-block: 12px;
  border-bottom: 1px solid var(--border-subtle);
}

.arg-row--switch {
  grid-template-columns: minmax(0, 1fr) auto;
}

.arg-row--block {
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
}

.arg-row:first-child {
  padding-top: 4px;
}

.arg-row:last-child {
  padding-bottom: 0;
  border-bottom: 0;
}

.arg-row__info {
  min-width: 0;
}

.arg-row__title-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.arg-row__title {
  color: var(--text);
  font-size: 15px;
  font-weight: 600;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.arg-row__status {
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background: var(--info-soft);
  color: var(--info);
  font-size: 11.5px;
  font-weight: 600;
}

.arg-row__status--saved {
  background: var(--accent-soft);
  color: var(--accent);
}

.arg-row__desc {
  margin: 5px 0 0;
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.arg-row__control {
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: stretch;
}

@container (max-width: 520px) {
  .arg-row {
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
  }
}

@media (max-width: 760px) {
  .arg-row {
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
  }
}
</style>
