<script setup lang="ts">
import { computed } from "vue";
import { Plus, Pencil, Trash2, Home, PlayCircle, Download } from "lucide-vue-next";
import UiSelect, { type UiSelectOption } from "@/components/ui/UiSelect.vue";
import UiButton from "@/components/ui/UiButton.vue";

export interface InstanceItem {
  name: string;
  label: string;
  subtitle?: string;
  badge?: string;
  isHome?: boolean;
}

const props = defineProps<{
  label: string;
  instances: InstanceItem[];
  current: string;
  addLabel: string;
  renameLabel: string;
  exportLabel?: string;
  deleteLabel: string;
}>();

const emit = defineEmits<{
  select: [name: string];
  add: [];
  rename: [name: string];
  export: [name: string];
  delete: [name: string];
}>();

const options = computed<UiSelectOption[]>(() =>
  props.instances.map((item) => ({
    value: item.name,
    label: item.label,
    subtitle: item.subtitle,
    badge: item.badge,
  }))
);

const isHomeSelected = computed(() => props.current === "Home");
</script>

<template>
  <div class="instance-switcher">
    <UiSelect
      :model-value="current"
      :options="options"
      :label="label"
      :rich="true"
      @update:model-value="emit('select', $event)"
    >
      <template #prefix>
        <span class="instance-switcher__avatar" aria-hidden="true">
          <Home v-if="isHomeSelected" :size="18" :stroke-width="1.8" />
          <PlayCircle v-else :size="18" :stroke-width="1.8" />
        </span>
      </template>
    </UiSelect>

    <div class="instance-switcher__actions">
      <UiButton variant="secondary" size="sm" @click="emit('add')">
        <Plus :size="15" :stroke-width="1.8" aria-hidden="true" />
        <span>{{ addLabel }}</span>
      </UiButton>
      <UiButton
        v-if="!isHomeSelected"
        variant="secondary"
        size="sm"
        @click="emit('rename', current)"
      >
        <Pencil :size="14" :stroke-width="1.8" aria-hidden="true" />
        <span>{{ renameLabel }}</span>
      </UiButton>
      <UiButton
        v-if="!isHomeSelected"
        variant="secondary"
        size="sm"
        @click="emit('export', current)"
      >
        <Download :size="14" :stroke-width="1.8" aria-hidden="true" />
        <span>{{ exportLabel || "Export" }}</span>
      </UiButton>
      <UiButton
        v-if="!isHomeSelected"
        variant="danger"
        size="sm"
        @click="emit('delete', current)"
      >
        <Trash2 :size="14" :stroke-width="1.8" aria-hidden="true" />
        <span>{{ deleteLabel }}</span>
      </UiButton>
    </div>
  </div>
</template>

<style scoped>
.instance-switcher {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.instance-switcher__avatar {
  display: grid;
  width: 36px;
  height: 36px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 50%;
  color: var(--info);
  background: var(--info-soft);
}

.instance-switcher__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
